import { zodResolver } from '@hookform/resolvers/zod';
import {
  AlertTriangle,
  Calendar,
  KeyRound,
  Lock,
  MapPin,
  Phone,
  Save,
  Settings,
  Shield,
  Trash2,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { extractErrorMessage } from '../api/client';
import { erpApi } from '../api/endpoints';
import { ThemeSlideToggle } from '../components/ThemeSlideToggle';
import { useAuthStore } from '../store/authStore';
import { useToastStore } from '../store/toastStore';
import { useUiStore } from '../store/uiStore';

const profileSchema = z.object({
  name: z.string().trim().min(2, 'Full name must be at least 2 characters').max(100),
  phone: z.string().trim().max(25),
  dob: z
    .string()
    .trim()
    .refine((v) => v === '' || /^\d{4}-\d{2}-\d{2}$/.test(v), 'Select a valid date of birth'),
  street: z.string().trim().max(150),
  area: z.string().trim().max(150),
  city: z.string().trim().max(80),
  state: z.string().trim().max(80),
  postalCode: z.string().trim().max(20),
  country: z.string().trim().max(80),
});

const passwordSchema = z
  .object({
    currentPassword: z.string().min(6, 'Enter your current password'),
    newPassword: z.string().min(6, 'New password must be at least 6 characters').max(128),
    confirmPassword: z.string().min(6, 'Confirm your new password'),
  })
  .refine((vals) => vals.newPassword === vals.confirmPassword, {
    message: 'New passwords do not match',
    path: ['confirmPassword'],
  });

type ProfileValues = z.infer<typeof profileSchema>;
type PasswordValues = z.infer<typeof passwordSchema>;

export function AccountSettingsPage() {
  const user = useAuthStore((s) => s.user);
  const setUser = useAuthStore((s) => s.setUser);
  const clearSession = useAuthStore((s) => s.clearSession);
  const theme = useUiStore((s) => s.theme);
  const showNotification = useToastStore((s) => s.showNotification);
  const navigate = useNavigate();

  const [loadingProfile, setLoadingProfile] = useState(true);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteConfirmInput, setDeleteConfirmInput] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const profileForm = useForm<ProfileValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      name: user?.name ?? '',
      phone: user?.phone ?? '',
      dob: user?.dob ?? '',
      street: user?.address?.street ?? '',
      area: user?.address?.area ?? '',
      city: user?.address?.city ?? '',
      state: user?.address?.state ?? '',
      postalCode: user?.address?.postalCode ?? '',
      country: user?.address?.country ?? 'India',
    },
  });

  const passwordForm = useForm<PasswordValues>({
    resolver: zodResolver(passwordSchema),
    defaultValues: {
      currentPassword: '',
      newPassword: '',
      confirmPassword: '',
    },
  });

  useEffect(() => {
    let active = true;
    erpApi
      .me()
      .then((me) => {
        if (!active) return;
        setUser(me);
        profileForm.reset({
          name: me.name ?? '',
          phone: me.phone ?? '',
          dob: me.dob ?? '',
          street: me.address?.street ?? '',
          area: me.address?.area ?? '',
          city: me.address?.city ?? '',
          state: me.address?.state ?? '',
          postalCode: me.address?.postalCode ?? '',
          country: me.address?.country || 'India',
        });
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingProfile(false);
      });
    return () => {
      active = false;
    };
  }, [profileForm, setUser]);

  async function onProfileSubmit(values: ProfileValues) {
    setProfileError(null);
    try {
      const updated = await erpApi.updateProfile({
        name: values.name,
        phone: values.phone,
        dob: values.dob,
        address: {
          street: values.street,
          area: values.area,
          city: values.city,
          state: values.state,
          postalCode: values.postalCode,
          country: values.country || 'India',
        },
      });
      setUser(updated);
      showNotification({
        variant: 'success',
        title: 'Account updated successfully!',
        message: 'Your name, date of birth, and address details have been saved.',
        durationMs: 4000,
      });
    } catch (err) {
      setProfileError(extractErrorMessage(err));
    }
  }

  async function onPasswordSubmit(values: PasswordValues) {
    setPasswordError(null);
    try {
      await erpApi.changePassword(values.currentPassword, values.newPassword);
      passwordForm.reset();
      showNotification({
        variant: 'success',
        title: 'Password changed successfully!',
        message: 'Your ERP account password has been updated.',
        durationMs: 4000,
      });
    } catch (err) {
      setPasswordError(extractErrorMessage(err));
    }
  }

  async function handleConfirmDeleteAccount() {
    if (deleteConfirmInput.trim().toUpperCase() !== 'DELETE') {
      setDeleteError('Please type DELETE to confirm permanent account deletion.');
      return;
    }

    setDeleting(true);
    setDeleteError(null);
    try {
      await erpApi.deleteAccount('DELETE');
      setDeleteModalOpen(false);
      clearSession();
      showNotification({
        variant: 'success',
        title: 'Account permanently deleted',
        message: 'Your ERP account and active sessions have been removed.',
        durationMs: 4500,
      });
      navigate('/login', { replace: true });
    } catch (err) {
      setDeleteError(extractErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary/15 text-primary ring-1 ring-primary/30">
            <Settings className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Account Settings</h1>
            <p className="text-xs opacity-70">
              Update your profile details, complete address, date of birth, theme, and security
            </p>
          </div>
        </div>
        <span className="badge badge-primary badge-soft font-semibold uppercase">{user?.role}</span>
      </div>

      {/* Appearance Theme Card */}
      <div className="card border border-base-content/10 bg-base-200 shadow-sm">
        <div className="card-body flex-row items-center justify-between py-4">
          <div>
            <h2 className="text-sm font-bold">Appearance Theme</h2>
            <p className="text-xs opacity-70">
              Slide to switch between {theme === 'night' ? 'Dark (Night)' : 'Light (Corporate)'} interface
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs font-semibold opacity-75">
              {theme === 'night' ? 'Dark' : 'Light'}
            </span>
            <ThemeSlideToggle />
          </div>
        </div>
      </div>

      {/* Personal Information & Complete Address */}
      <div className="card border border-base-content/10 bg-base-200 shadow-sm">
        <div className="card-body space-y-4">
          <div className="flex items-center justify-between border-b border-base-content/10 pb-3">
            <div className="flex items-center gap-2">
              <UserIcon className="h-4 w-4 text-primary" />
              <h2 className="text-base font-bold">Personal Profile &amp; Address</h2>
            </div>
            {loadingProfile && <span className="loading loading-spinner loading-xs text-primary" />}
          </div>

          {profileError && (
            <div role="alert" className="alert alert-error alert-soft py-2 text-xs">
              <span>{profileError}</span>
            </div>
          )}

          <form onSubmit={profileForm.handleSubmit(onProfileSubmit)} className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <fieldset className="fieldset">
                <legend className="fieldset-legend text-xs">Full Name</legend>
                <input
                  type="text"
                  className="input input-bordered w-full"
                  placeholder="Enter your full name"
                  {...profileForm.register('name')}
                />
                {profileForm.formState.errors.name && (
                  <p className="text-xs text-error">{profileForm.formState.errors.name.message}</p>
                )}
              </fieldset>

              <fieldset className="fieldset">
                <legend className="fieldset-legend flex items-center gap-1.5 text-xs">
                  <Lock className="h-3 w-3 opacity-70" />
                  Email Address (Locked)
                </legend>
                <input
                  type="email"
                  disabled
                  readOnly
                  value={user?.email ?? ''}
                  className="input input-bordered w-full cursor-not-allowed opacity-70"
                />
              </fieldset>

              <fieldset className="fieldset md:col-span-2">
                <legend className="fieldset-legend flex items-center gap-1.5 text-xs">
                  <Shield className="h-3.5 w-3.5 text-primary" />
                  Account Role (Locked)
                </legend>
                <label className="input input-bordered flex w-full cursor-not-allowed items-center justify-between opacity-75">
                  <input
                    type="text"
                    disabled
                    readOnly
                    value={user?.role ?? ''}
                    className="grow cursor-not-allowed bg-transparent font-semibold uppercase tracking-wider focus:outline-none"
                  />
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium opacity-70">
                    <Lock className="h-3.5 w-3.5" />
                    Admin Managed
                  </span>
                </label>
              </fieldset>

              <fieldset className="fieldset">
                <legend className="fieldset-legend flex items-center gap-1.5 text-xs">
                  <Calendar className="h-3.5 w-3.5 text-primary" />
                  Date of Birth
                </legend>
                <input
                  type="date"
                  className="input input-bordered w-full"
                  {...profileForm.register('dob')}
                />
                {profileForm.formState.errors.dob && (
                  <p className="text-xs text-error">{profileForm.formState.errors.dob.message}</p>
                )}
              </fieldset>

              <fieldset className="fieldset">
                <legend className="fieldset-legend flex items-center gap-1.5 text-xs">
                  <Phone className="h-3.5 w-3.5 text-primary" />
                  Phone Number
                </legend>
                <input
                  type="tel"
                  placeholder="+91 98765 43210"
                  className="input input-bordered w-full"
                  {...profileForm.register('phone')}
                />
              </fieldset>
            </div>

            <div className="pt-2">
              <div className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider opacity-80">
                <MapPin className="h-3.5 w-3.5 text-primary" />
                Complete Address
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <fieldset className="fieldset md:col-span-2">
                  <legend className="fieldset-legend text-xs">
                    Street / House No. / Building Name
                  </legend>
                  <input
                    type="text"
                    placeholder="e.g. 42B Park Street, Horizon Tower"
                    className="input input-bordered w-full"
                    {...profileForm.register('street')}
                  />
                </fieldset>

                <fieldset className="fieldset md:col-span-2">
                  <legend className="fieldset-legend text-xs">
                    Area / Locality / Landmark
                  </legend>
                  <input
                    type="text"
                    placeholder="e.g. Near Metro Gate 2"
                    className="input input-bordered w-full"
                    {...profileForm.register('area')}
                  />
                </fieldset>

                <fieldset className="fieldset">
                  <legend className="fieldset-legend text-xs">City / District</legend>
                  <input
                    type="text"
                    placeholder="e.g. Kolkata"
                    className="input input-bordered w-full"
                    {...profileForm.register('city')}
                  />
                </fieldset>

                <fieldset className="fieldset">
                  <legend className="fieldset-legend text-xs">State / Province</legend>
                  <input
                    type="text"
                    placeholder="e.g. West Bengal"
                    className="input input-bordered w-full"
                    {...profileForm.register('state')}
                  />
                </fieldset>

                <fieldset className="fieldset">
                  <legend className="fieldset-legend text-xs">Postal / PIN Code</legend>
                  <input
                    type="text"
                    placeholder="e.g. 700016"
                    className="input input-bordered w-full"
                    {...profileForm.register('postalCode')}
                  />
                </fieldset>

                <fieldset className="fieldset">
                  <legend className="fieldset-legend text-xs">Country</legend>
                  <input
                    type="text"
                    placeholder="India"
                    className="input input-bordered w-full"
                    {...profileForm.register('country')}
                  />
                </fieldset>
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={profileForm.formState.isSubmitting}
                className="btn btn-primary gap-2"
              >
                {profileForm.formState.isSubmitting ? (
                  <span className="loading loading-spinner loading-xs" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                {profileForm.formState.isSubmitting ? 'Saving...' : 'Save Profile Changes'}
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Password Security Card */}
      <div className="card border border-base-content/10 bg-base-200 shadow-sm">
        <div className="card-body space-y-4">
          <div className="flex items-center gap-2 border-b border-base-content/10 pb-3">
            <KeyRound className="h-4 w-4 text-primary" />
            <h2 className="text-base font-bold">Change Password</h2>
          </div>

          {passwordError && (
            <div role="alert" className="alert alert-error alert-soft py-2 text-xs">
              <span>{passwordError}</span>
            </div>
          )}

          <form onSubmit={passwordForm.handleSubmit(onPasswordSubmit)} className="grid gap-4 md:grid-cols-3">
            <fieldset className="fieldset">
              <legend className="fieldset-legend text-xs">Current Password</legend>
              <input
                type="password"
                className="input input-bordered w-full"
                {...passwordForm.register('currentPassword')}
              />
              {passwordForm.formState.errors.currentPassword && (
                <p className="text-xs text-error">
                  {passwordForm.formState.errors.currentPassword.message}
                </p>
              )}
            </fieldset>

            <fieldset className="fieldset">
              <legend className="fieldset-legend text-xs">New Password</legend>
              <input
                type="password"
                className="input input-bordered w-full"
                {...passwordForm.register('newPassword')}
              />
              {passwordForm.formState.errors.newPassword && (
                <p className="text-xs text-error">
                  {passwordForm.formState.errors.newPassword.message}
                </p>
              )}
            </fieldset>

            <fieldset className="fieldset">
              <legend className="fieldset-legend text-xs">Confirm New Password</legend>
              <input
                type="password"
                className="input input-bordered w-full"
                {...passwordForm.register('confirmPassword')}
              />
              {passwordForm.formState.errors.confirmPassword && (
                <p className="text-xs text-error">
                  {passwordForm.formState.errors.confirmPassword.message}
                </p>
              )}
            </fieldset>

            <div className="flex justify-end md:col-span-3">
              <button
                type="submit"
                disabled={passwordForm.formState.isSubmitting}
                className="btn btn-outline btn-primary btn-sm"
              >
                {passwordForm.formState.isSubmitting && (
                  <span className="loading loading-spinner loading-xs" />
                )}
                Update Password
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Danger Zone — Permanent Account Deletion */}
      <div className="card border border-rose-500/35 bg-rose-950/15 shadow-sm">
        <div className="card-body flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="flex items-center gap-2 text-rose-400">
              <AlertTriangle className="h-4 w-4" />
              <h2 className="text-base font-bold">Delete Account Permanently</h2>
            </div>
            <p className="mt-1 text-xs opacity-75">
              Once deleted, your profile, address, DOB, and login credentials are permanently erased and cannot be recovered.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setDeleteConfirmInput('');
              setDeleteError(null);
              setDeleteModalOpen(true);
            }}
            className="liquid-shine-btn btn btn-sm shrink-0 gap-2 rounded-xl border border-rose-300/45 bg-gradient-to-r from-rose-600 via-red-600 to-rose-500 font-semibold text-white shadow-[0_8px_22px_rgba(225,29,72,0.35)] hover:brightness-110"
          >
            <Trash2 className="h-4 w-4" />
            Delete My Account
          </button>
        </div>
      </div>

      {/* Confirmed Deletion Popup Modal */}
      {deleteModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 px-4 backdrop-blur-sm"
        >
          <div className="relative w-full max-w-md rounded-3xl border border-rose-400/40 bg-base-200 p-6 shadow-2xl">
            <button
              type="button"
              aria-label="Close confirmation"
              disabled={deleting}
              onClick={() => setDeleteModalOpen(false)}
              className="btn btn-circle btn-ghost btn-xs absolute top-4 right-4"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-rose-400/40 bg-rose-500/20 text-rose-400">
              <AlertTriangle className="h-6 w-6" />
            </div>

            <h3 className="text-center text-lg font-bold">
              Confirm Permanent Account Deletion
            </h3>
            <p className="mt-2 text-center text-xs leading-relaxed opacity-80">
              Are you sure you want to permanently delete <strong>{user?.email}</strong>? This action cannot be undone. Type <strong>DELETE</strong> below to confirm.
            </p>

            {deleteError && (
              <div role="alert" className="alert alert-error alert-soft mt-3 py-2 text-xs">
                <span>{deleteError}</span>
              </div>
            )}

            <input
              type="text"
              value={deleteConfirmInput}
              disabled={deleting}
              onChange={(e) => setDeleteConfirmInput(e.target.value)}
              placeholder="Type DELETE to confirm"
              className="input input-bordered mt-4 w-full border-rose-400/40 text-center font-semibold tracking-wider uppercase"
            />

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteModalOpen(false)}
                className="btn btn-ghost btn-sm"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting || deleteConfirmInput.trim().toUpperCase() !== 'DELETE'}
                onClick={handleConfirmDeleteAccount}
                className="liquid-shine-btn btn btn-sm gap-2 rounded-xl border border-rose-300/45 bg-gradient-to-r from-rose-600 via-red-600 to-rose-500 font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
              >
                {deleting && <span className="loading loading-spinner loading-xs" />}
                {deleting ? 'Deleting...' : 'Permanently Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
