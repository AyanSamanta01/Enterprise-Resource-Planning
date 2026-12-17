import { BellRing, Calendar, Check, CheckCircle2, ChevronDown, ClipboardList, Cpu, Database, Download, Lock, MailCheck, RefreshCw, RotateCcw, Shield, ShieldAlert, Users, X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { extractErrorMessage } from '../api/client';
import { erpApi } from '../api/endpoints';
import { WaveLoader } from '../components/WaveLoader';
import { useAuthRoles } from '../store/authStore';
import { useErpStore } from '../store/erpStore';
import { useToastStore } from '../store/toastStore';

function formatDateInput(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

export function AdminPage() {
    const { user, isAdmin, canEdit } = useAuthRoles();
    const navigate = useNavigate();
    const fetchPendingApprovals = useErpStore((s) => s.fetchPendingApprovals);
    const fetchNotifications = useErpStore((s) => s.fetchNotifications);
    const showNotification = useToastStore((s) => s.showNotification);

    const [health, setHealth] = useState(null);
    const [loadingHealth, setLoadingHealth] = useState(true);
    const [users, setUsers] = useState([]);
    const [auditLogs, setAuditLogs] = useState([]);
    const [trainingAll, setTrainingAll] = useState(false);
    const [actingUserId, setActingUserId] = useState(null);
    const [draftRoles, setDraftRoles] = useState({});
    const [roleUpdateState, setRoleUpdateState] = useState({});
    const [reopenedCaseRoles, setReopenedCaseRoles] = useState({});
    const todayDate = new Date();
    const todayIso = formatDateInput(todayDate);
    const defaultFromDate = new Date(todayDate);
    defaultFromDate.setMonth(defaultFromDate.getMonth() - 1);
    const defaultFromIso = formatDateInput(defaultFromDate);

    const [openRoleMenuId, setOpenRoleMenuId] = useState(null);
    const [exportOpen, setExportOpen] = useState(false);
    const [exportDuration, setExportDuration] = useState('1m');
    const [exportFrom, setExportFrom] = useState(defaultFromIso);
    const [exportTo, setExportTo] = useState(todayIso);
    const [exporting, setExporting] = useState(false);
    const [exportError, setExportError] = useState(null);
    const [message, setMessage] = useState(null);
    const [error, setError] = useState(null);

    const loadHealth = useCallback(async () => {
        setLoadingHealth(true);
        try {
            const h = await erpApi.getHealth();
            setHealth(h);
        }
        catch (err) {
            setError(extractErrorMessage(err));
        }
        finally {
            setLoadingHealth(false);
        }
    }, []);

    const loadAdminData = useCallback(async () => {
        if (isAdmin) {
            erpApi
                .listUsers()
                .then(setUsers)
                .catch((err) => setError(extractErrorMessage(err)));
            fetchPendingApprovals();
        }
        if (canEdit) {
            erpApi
                .getAuditLogs({ limit: 15 })
                .then((res) => setAuditLogs(res.items ?? res ?? []))
                .catch(() => { });
        }
    }, [isAdmin, canEdit, fetchPendingApprovals]);

    useEffect(() => {
        if (!isAdmin) {
            return;
        }
        loadHealth();
        loadAdminData();
    }, [isAdmin, loadHealth, loadAdminData]);

    const reopenedApplications = users.filter((u) => u.approvalStatus === 'PENDING' && reopenedCaseRoles[u.id] !== undefined);
    const pendingApplications = users.filter((u) => u.approvalStatus === 'PENDING' && reopenedCaseRoles[u.id] === undefined);

    async function handleApproveApplication(target, overrideRole) {
        setActingUserId(target.id);
        setMessage(null);
        setError(null);
        try {
            if (overrideRole && overrideRole !== target.role) {
                await erpApi.updateUserRole(target.id, overrideRole);
            }
            const res = await erpApi.approveUserApplication(target.id);
            setUsers((prev) => prev.map((u) => (u.id === target.id ? { ...u, ...res.user } : u)));
            setReopenedCaseRoles((prev) => {
                if (prev[target.id] === undefined)
                    return prev;
                const copy = { ...prev };
                delete copy[target.id];
                return copy;
            });
            setMessage(res.message);
            showNotification({
                variant: res.emailSent ? 'success' : 'warning',
                title: res.emailSent ? 'Application Approved & Email Sent!' : 'Approved (Email Warning)',
                message: res.message,
                durationMs: 5000,
            });
            fetchNotifications();
            await loadAdminData();
        }
        catch (err) {
            setError(extractErrorMessage(err));
        }
        finally {
            setActingUserId(null);
        }
    }

    async function handleSaveReopenedRole(target) {
        const nextRole = reopenedCaseRoles[target.id];
        if (!nextRole || nextRole === target.role)
            return;
        setActingUserId(target.id);
        setMessage(null);
        setError(null);
        try {
            const updated = await erpApi.updateUserRole(target.id, nextRole);
            setUsers((prev) => prev.map((u) => (u.id === target.id ? { ...u, role: updated.role } : u)));
            setMessage(`Selected role ${updated.role} for ${updated.name}. Click OK to approve and send verification Gmail.`);
            showNotification({
                variant: 'success',
                title: 'Role Selected',
                message: `${updated.name} role updated to ${updated.role}. Click OK to approve & email.`,
                durationMs: 4000,
            });
            await loadAdminData();
        }
        catch (err) {
            setError(extractErrorMessage(err));
        }
        finally {
            setActingUserId(null);
        }
    }

    async function handleRejectApplication(target) {
        setActingUserId(target.id);
        setMessage(null);
        setError(null);
        try {
            const updated = await erpApi.rejectUserApplication(target.id);
            setUsers((prev) => prev.map((u) => (u.id === target.id ? { ...u, ...updated } : u)));
            setReopenedCaseRoles((prev) => {
                if (prev[target.id] === undefined)
                    return prev;
                const copy = { ...prev };
                delete copy[target.id];
                return copy;
            });
            setDraftRoles((prev) => {
                if (!prev[target.id])
                    return prev;
                const copy = { ...prev };
                delete copy[target.id];
                return copy;
            });
            setRoleUpdateState((prev) => {
                if (!prev[target.id])
                    return prev;
                const copy = { ...prev };
                delete copy[target.id];
                return copy;
            });
            setMessage(`Declined ${target.role} application for ${target.email}. Role selection is now locked until reopened.`);
            fetchNotifications();
            await loadAdminData();
        }
        catch (err) {
            setError(extractErrorMessage(err));
        }
        finally {
            setActingUserId(null);
        }
    }

    async function handleReopenApplication(target) {
        setActingUserId(target.id);
        setMessage(null);
        setError(null);
        try {
            const reopened = await erpApi.reopenUserApplication(target.id);
            setUsers((prev) => prev.map((u) => (u.id === target.id ? { ...u, ...reopened } : u)));
            setReopenedCaseRoles((prev) => ({ ...prev, [target.id]: reopened.role }));
            setMessage(`Case reopened for ${reopened.name}. Select the role right here and click OK to approve.`);
            showNotification({
                variant: 'info',
                title: 'Case Reopened',
                message: `Role selection unlocked for ${reopened.name}. Pick a role and click OK to approve.`,
                durationMs: 4500,
            });
            fetchNotifications();
            await loadAdminData();
        }
        catch (err) {
            setError(extractErrorMessage(err));
        }
        finally {
            setActingUserId(null);
        }
    }

    useEffect(() => {
        if (!openRoleMenuId && !exportOpen) {
            return undefined;
        }
        const handleOutside = (event) => {
            if (!(event.target instanceof Element)) {
                setOpenRoleMenuId(null);
                setExportOpen(false);
                return;
            }
            if (openRoleMenuId && !event.target.closest('[data-role-dropdown]')) {
                setOpenRoleMenuId(null);
            }
            if (exportOpen && !event.target.closest('[data-audit-export]')) {
                setExportOpen(false);
            }
        };
        const handleKeyDown = (event) => {
            if (event.key === 'Escape') {
                setOpenRoleMenuId(null);
                setExportOpen(false);
            }
        };
        document.addEventListener('mousedown', handleOutside);
        window.addEventListener('keydown', handleKeyDown);
        return () => {
            document.removeEventListener('mousedown', handleOutside);
            window.removeEventListener('keydown', handleKeyDown);
        };
    }, [openRoleMenuId, exportOpen]);

    async function handleExportAuditLogs() {
        setExportError(null);
        if (exportDuration === 'custom') {
            if (!exportFrom || !exportTo) {
                setExportError('Please select both From Date and To Date.');
                return;
            }
            if (exportFrom > exportTo) {
                setExportError('From Date must be on or before To Date.');
                return;
            }
        }
        setExporting(true);
        try {
            const params = exportDuration === 'custom'
                ? { duration: 'custom', from: exportFrom, to: exportTo }
                : { duration: exportDuration };
            const filename = exportDuration === 'custom'
                ? `audit-logs-${exportFrom}-to-${exportTo}.csv`
                : `audit-logs-${exportDuration}.csv`;
            const rangeLabel = exportDuration === 'custom'
                ? `${exportFrom} to ${exportTo}`
                : exportDuration === '1m'
                    ? 'last 1 month'
                    : exportDuration === '3m'
                        ? 'last 3 months'
                        : 'last 6 months';
            await erpApi.downloadAuditLogsCsv(params, filename);
            setExportOpen(false);
            showNotification({
                variant: 'success',
                title: 'Audit Logs Downloaded',
                message: `Exported all audit actions for ${rangeLabel} (${filename}).`,
                durationMs: 4000,
            });
        }
        catch (err) {
            setExportError(extractErrorMessage(err));
        }
        finally {
            setExporting(false);
        }
    }

      function handleRoleSelect(targetUser, nextRole) {
        setOpenRoleMenuId(null);
        if (targetUser.id === user?.id || targetUser.approvalStatus === 'REJECTED') {
            return;
        }
        if (nextRole === targetUser.role) {
            setDraftRoles((prev) => {
                if (!prev[targetUser.id])
                    return prev;
                const copy = { ...prev };
                delete copy[targetUser.id];
                return copy;
            });
            setRoleUpdateState((prev) => ({ ...prev, [targetUser.id]: 'same' }));
            showNotification({
                variant: 'warning',
                title: 'Same Role Selected',
                message: `${targetUser.name} already has the ${nextRole} role.`,
                durationMs: 3500,
            });
            return;
        }
        setRoleUpdateState((prev) => {
            if (!prev[targetUser.id])
                return prev;
            const copy = { ...prev };
            delete copy[targetUser.id];
            return copy;
        });
        setDraftRoles((prev) => ({ ...prev, [targetUser.id]: nextRole }));
    }

    function handleCancelRoleChange(targetId) {
        setDraftRoles((prev) => {
            const copy = { ...prev };
            delete copy[targetId];
            return copy;
        });
        setRoleUpdateState((prev) => {
            if (!prev[targetId])
                return prev;
            const copy = { ...prev };
            delete copy[targetId];
            return copy;
        });
    }

    async function handleApplyRoleChange(targetId) {
        if (targetId === user?.id) {
            return;
        }
        const nextRole = draftRoles[targetId];
        if (!nextRole) {
            return;
        }
        setError(null);
        setMessage(null);
        setRoleUpdateState((prev) => ({ ...prev, [targetId]: 'saving' }));
        try {
            const updated = await erpApi.updateUserRole(targetId, nextRole);
            setUsers((prev) => prev.map((u) => (u.id === targetId ? { ...u, role: updated.role } : u)));
            setDraftRoles((prev) => {
                const copy = { ...prev };
                delete copy[targetId];
                return copy;
            });
            setRoleUpdateState((prev) => ({ ...prev, [targetId]: 'active' }));
            setMessage(`Role updated for ${updated.name}: ${updated.role} is now active.`);
            showNotification({
                variant: 'success',
                title: 'Role Active',
                message: `${updated.name} is now active as ${updated.role} in database.`,
                durationMs: 4000,
            });
            await loadAdminData();
        }
        catch (err) {
            setRoleUpdateState((prev) => {
                const copy = { ...prev };
                delete copy[targetId];
                return copy;
            });
            setError(extractErrorMessage(err));
        }
    }

    async function handleBatchTrain() {
        setTrainingAll(true);
        setMessage(null);
        setError(null);
        try {
            const res = await erpApi.trainModels();
            setMessage(`Successfully trained/evaluated ${res.results?.length ?? 0} product models.`);
            await loadHealth();
        }
        catch (err) {
            setError(extractErrorMessage(err));
        }
        finally {
            setTrainingAll(false);
        }
    }

    if (!isAdmin) {
        return (<div className="flex min-h-[60vh] items-center justify-center">
          <div className="card max-w-md border border-rose-400/35 bg-base-200 shadow-xl">
            <div className="card-body items-center text-center gap-3 p-7">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-rose-400/40 bg-rose-500/15 text-rose-400">
                <Lock className="h-6 w-6"/>
              </div>
              <h1 className="text-xl font-bold">System &amp; Audit Locked</h1>
              <p className="text-sm opacity-75">
                You are not eligible for that. Only <strong>ADMIN</strong> accounts can access System Health, Approvals &amp; Audit.
              </p>
              <button type="button" onClick={() => navigate('/', { replace: true })} className="btn btn-primary btn-sm mt-2">
                Back to Dashboard
              </button>
            </div>
          </div>
        </div>);
    }

    if (loadingHealth && !health) {
        return <WaveLoader fullScreen label="Loading system health & audit..."/>;
    }

    return (<div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">System Health, Approvals &amp; Audit</h1>
          <p className="text-sm opacity-70">
            Role application notifications, service diagnostics, ML batch training, and audit trail
          </p>
        </div>
        {canEdit && (<button onClick={handleBatchTrain} disabled={trainingAll} className="btn btn-primary btn-sm gap-2">
            <RefreshCw className={`h-3.5 w-3.5 ${trainingAll ? 'animate-spin' : ''}`}/>
            {trainingAll ? 'Training All Models...' : 'Batch Retrain All ML Models'}
          </button>)}
      </div>

      {message && (<div role="alert" className="alert alert-success alert-soft text-xs">
          <span>{message}</span>
        </div>)}
      {error && (<div role="alert" className="alert alert-error alert-soft text-xs">
          <span>{error}</span>
        </div>)}

      {/* Admin Notification Card for Pending MANAGER / ADMIN Applications */}
      {isAdmin && pendingApplications.length > 0 && (<div className="card border border-amber-400/45 bg-amber-500/10 shadow-md">
          <div className="card-body gap-3 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 text-amber-300">
                <BellRing className="h-5 w-5 animate-pulse"/>
                <h2 className="text-base font-bold">
                  Pending Role Applications ({pendingApplications.length})
                </h2>
              </div>
              <span className="badge badge-warning badge-sm font-semibold">
                Action Required
              </span>
            </div>
            <p className="text-xs opacity-85">
              Users below applied for elevated access (<strong>MANAGER</strong> or <strong>ADMIN</strong>). Click <strong>OK</strong> to approve their account and send a verification link to their Gmail.
            </p>
            <div className="space-y-2.5 pt-1">
              {pendingApplications.map((applicant) => {
                const isBusy = actingUserId === applicant.id;
                return (<div key={applicant.id} className="clay-surface flex flex-col justify-between gap-3 p-3.5 sm:flex-row sm:items-center">
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold">{applicant.name}</span>
                        <span className="badge badge-primary badge-xs font-bold uppercase">
                          {applicant.role}
                        </span>
                        <span className="badge badge-warning badge-soft badge-xs">PENDING</span>
                      </div>
                      <p className="text-xs opacity-75">{applicant.email}</p>
                      <p className="text-[11px] opacity-55">
                        Applied: {new Date(applicant.createdAt).toLocaleString()}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <button type="button" disabled={isBusy} onClick={() => handleApproveApplication(applicant)} className="btn btn-success btn-sm gap-1.5 text-white">
                        {isBusy ? (<span className="loading loading-spinner loading-xs"/>) : (<Check className="h-4 w-4"/>)}
                        {isBusy ? 'Sending...' : 'OK'}
                      </button>
                      <button type="button" disabled={isBusy} onClick={() => handleRejectApplication(applicant)} className="btn btn-outline btn-error btn-sm gap-1">
                        <X className="h-4 w-4"/>
                        Decline
                      </button>
                    </div>
                  </div>);
            })}
            </div>
          </div>
        </div>)}

      {/* Reopened Role Cases (Shown only when a rejected case is reopened) */}
      {isAdmin && reopenedApplications.length > 0 && (<div className="card border border-sky-400/45 bg-sky-500/10 shadow-md">
          <div className="card-body gap-3 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 text-sky-400">
                <ShieldAlert className="h-5 w-5"/>
                <h2 className="text-base font-bold">
                  Reopened Role Case ({reopenedApplications.length})
                </h2>
              </div>
              <span className="badge badge-info badge-sm font-semibold">
                Case Opened — Select Role &amp; Approve
              </span>
            </div>
            <p className="text-xs opacity-85">
              Select the role for this reopened case, optionally click <strong>Apply Role</strong>, and click <strong>OK</strong> to approve &amp; send the Gmail verification link (or <strong>Decline</strong> to re-lock).
            </p>
            <div className="space-y-2.5 pt-1">
              {reopenedApplications.map((caseUser) => {
                const isBusy = actingUserId === caseUser.id;
                const selectedCaseRole = reopenedCaseRoles[caseUser.id] ?? caseUser.role;
                const roleChanged = selectedCaseRole !== caseUser.role;

                return (<div key={caseUser.id} className="clay-surface flex flex-col justify-between gap-3 p-3.5 lg:flex-row lg:items-center">
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold">{caseUser.name}</span>
                        <span className="badge badge-info badge-soft badge-xs font-bold uppercase">
                          CASE REOPENED
                        </span>
                        <span className="badge badge-primary badge-xs font-bold uppercase">
                          {caseUser.role}
                        </span>
                      </div>
                      <p className="text-xs opacity-75">{caseUser.email}</p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        aria-label={`Select role for ${caseUser.name}`}
                        disabled={isBusy}
                        value={selectedCaseRole}
                        onChange={(e) => setReopenedCaseRoles((prev) => ({
                          ...prev,
                          [caseUser.id]: e.target.value,
                        }))}
                        className="select select-bordered select-sm h-8 min-h-8 w-32 font-semibold"
                      >
                        <option value="ADMIN">ADMIN</option>
                        <option value="MANAGER">MANAGER</option>
                        <option value="VIEWER">VIEWER</option>
                      </select>
                      {roleChanged && (<button type="button" disabled={isBusy} onClick={() => handleSaveReopenedRole(caseUser)} className="btn btn-outline btn-primary btn-sm h-8 min-h-8">
                          Apply Role
                        </button>)}
                      <button type="button" disabled={isBusy} onClick={() => handleApproveApplication(caseUser, selectedCaseRole)} className="btn btn-success btn-sm h-8 min-h-8 gap-1.5 text-white">
                        {isBusy ? (<span className="loading loading-spinner loading-xs"/>) : (<Check className="h-4 w-4"/>)}
                        {isBusy ? 'Sending...' : 'OK'}
                      </button>
                      <button type="button" disabled={isBusy} onClick={() => handleRejectApplication(caseUser)} className="btn btn-outline btn-error btn-sm h-8 min-h-8 gap-1">
                        <X className="h-4 w-4"/>
                        Decline
                      </button>
                    </div>
                  </div>);
              })}
            </div>
          </div>
        </div>)}

      <div className="stats stats-vertical sm:stats-horizontal w-full border border-base-content/10 bg-base-200 shadow">
        <div className="stat">
          <div className="stat-figure text-success">
            <Database className="h-5 w-5"/>
          </div>
          <div className="stat-title text-xs uppercase">MongoDB Atlas Database</div>
          <div className="stat-value text-lg uppercase">
            {health?.services.database ?? 'checking...'}
          </div>
          <div className="stat-desc">
            {health?.services.databaseEngine ?? 'MongoDB Atlas (Mongoose)'}
          </div>
        </div>

        <div className="stat">
          <div className="stat-figure text-primary">
            <Cpu className="h-5 w-5"/>
          </div>
          <div className="stat-title text-xs uppercase">Python ML Service</div>
          <div className="stat-value text-lg uppercase">
            {health?.services.mlService ?? 'checking...'}
          </div>
          <div className="stat-desc">
            Artifacts: {health?.services.mlArtifacts ?? 0} · Registry: {health?.services.registeredModels ?? 0}
          </div>
        </div>

        <div className="stat">
          <div className="stat-figure text-info">
            <Shield className="h-5 w-5"/>
          </div>
          <div className="stat-title text-xs uppercase">Current Session</div>
          <div className="stat-value text-lg">{user?.role}</div>
          <div className="stat-desc">{user?.email}</div>
        </div>
      </div>

      {isAdmin && (<div className="card border border-base-content/10 bg-base-200 shadow">
          <div className="card-body p-5">
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-primary"/>
                <h2 className="card-title text-sm">RBAC User Management</h2>
              </div>
              {pendingApplications.length === 0 && (<span className="inline-flex items-center gap-1 text-xs text-success">
                  <MailCheck className="h-3.5 w-3.5"/>
                  No pending role applications
                </span>)}
            </div>
            <div className="overflow-x-auto lg:overflow-visible">
              <table className="table table-zebra table-sm table-fixed w-full min-w-[1025px]">
                <colgroup>
                  <col className="w-[150px]"/>
                  <col className="w-[215px]"/>
                  <col className="w-[375px]"/>
                  <col className="w-[95px]"/>
                  <col className="w-[110px]"/>
                  <col className="w-[80px]"/>
                </colgroup>
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Email</th>
                    <th>Role</th>
                    <th>Approval</th>
                    <th>Email Verified</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((u, idx) => {
                    const isSelf = u.id === user?.id;
                    const isRejected = u.approvalStatus === 'REJECTED';
                    const isRoleLocked = isSelf || isRejected;
                    const isBusyRow = actingUserId === u.id;
                    const draftRole = draftRoles[u.id];
                    const selectedRole = draftRole ?? u.role;
                    const hasPendingRole = Boolean(!isRoleLocked && draftRole && draftRole !== u.role);
                    const phase = roleUpdateState[u.id];
                    const isSavingRole = phase === 'saving';
                    const isRoleActive = phase === 'active';
                    const isSameRole = phase === 'same';
                    const isMenuOpen = openRoleMenuId === u.id && !isRoleLocked;
                    const openUpward = idx > 0 && idx >= users.length - 2;
                    return (<tr key={u.id}>
                      <td className="font-medium">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="truncate" title={u.name}>{u.name}</span>
                          {isSelf && (<span className="badge badge-info badge-soft badge-xs shrink-0">You</span>)}
                        </div>
                      </td>
                      <td className="opacity-70">
                        <span className="block truncate" title={u.email}>{u.email}</span>
                      </td>
                      <td>
                        <div className="flex flex-nowrap items-center gap-2 transition-all duration-300">
                          <div className="relative shrink-0" data-role-dropdown="">
                            <button
                              type="button"
                              disabled={isRoleLocked || isSavingRole}
                              aria-haspopup="listbox"
                              aria-expanded={isMenuOpen}
                              title={isSelf
                                ? 'You cannot change your own role'
                                : isRejected
                                    ? 'Rejected application — Reopen case first before selecting a role'
                                    : 'Select user role'}
                              onClick={() => setOpenRoleMenuId((prev) => (prev === u.id ? null : u.id))}
                              className={`clay-surface flex h-7 w-28 items-center justify-between rounded-xl px-2.5 text-xs font-medium transition-all ${
                                isRoleLocked || isSavingRole
                                  ? 'cursor-not-allowed opacity-60'
                                  : isMenuOpen
                                      ? 'ring-2 ring-primary/45'
                                      : 'hover:-translate-y-[0.5px]'
                              }`}
                            >
                              <span>{selectedRole}</span>
                              {isRejected
                                ? <Lock className="h-3.5 w-3.5 text-rose-400"/>
                                : <ChevronDown className={`h-3.5 w-3.5 opacity-70 transition-transform duration-200 ${isMenuOpen ? 'rotate-180' : ''}`}/>}
                            </button>

                            {isMenuOpen && (<ul
                                role="listbox"
                                className={`clay-popover animate-page-enter absolute left-0 z-50 w-32 rounded-2xl p-1.5 ${
                                  openUpward ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
                                }`}
                              >
                                {['ADMIN', 'MANAGER', 'VIEWER'].map((roleOption) => {
                                  const isCurrentSaved = roleOption === u.role;
                                  const isHighlighted = roleOption === selectedRole;
                                  return (<li key={roleOption}>
                                      <button
                                        type="button"
                                        role="option"
                                        aria-selected={isHighlighted}
                                        onClick={() => handleRoleSelect(u, roleOption)}
                                        className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors ${
                                          isHighlighted
                                            ? 'bg-primary/15 font-semibold text-primary'
                                            : 'hover:bg-base-300'
                                        }`}
                                      >
                                        <span>{roleOption}</span>
                                        {isCurrentSaved && (<span className="h-1.5 w-1.5 rounded-full bg-emerald-400" title="Current saved role"/>)}
                                      </button>
                                    </li>);
                                })}
                              </ul>)}
                          </div>
                          {isSelf && (<Lock className="h-3.5 w-3.5 shrink-0 opacity-60" title="Own role locked"/>)}
                          {isRejected && (<button
                              type="button"
                              disabled={isBusyRow}
                              onClick={() => handleReopenApplication(u)}
                              title="Reopen rejected case to unlock role selection"
                              className="btn btn-warning btn-xs h-7 min-h-7 shrink-0 gap-1 rounded-xl px-2.5 text-[11px] font-semibold text-slate-950"
                            >
                              {isBusyRow ? (<span className="loading loading-spinner loading-xs"/>) : (<RotateCcw className="h-3 w-3"/>)}
                              Reopen Case
                            </button>)}
                          {hasPendingRole && (<div className="animate-page-enter flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-amber-400/35 bg-amber-500/10 px-2 py-1 transition-all duration-300">
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-300">
                                <span className={`h-1.5 w-1.5 rounded-full bg-amber-400 ${isSavingRole ? 'animate-ping' : 'animate-pulse'}`}/>
                                Pending...
                              </span>
                              <button type="button" disabled={isSavingRole} onClick={() => handleApplyRoleChange(u.id)} className="btn btn-success btn-xs h-6 min-h-6 gap-1 px-2 text-[11px] text-white">
                                {isSavingRole ? (<span className="loading loading-spinner loading-xs"/>) : (<Check className="h-3 w-3"/>)}
                                Apply
                              </button>
                              <button type="button" disabled={isSavingRole} onClick={() => handleCancelRoleChange(u.id)} className="btn btn-ghost btn-xs h-6 min-h-6 gap-1 border border-base-content/20 px-2 text-[11px]">
                                <X className="h-3 w-3"/>
                                Cancel
                              </button>
                            </div>)}
                          {!hasPendingRole && isRoleActive && (<span className="animate-page-enter inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-emerald-400/45 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300 transition-all duration-300">
                              <CheckCircle2 className="h-3 w-3"/>
                              Role Active
                            </span>)}
                          {!hasPendingRole && isSameRole && (<span className="animate-page-enter inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-amber-400/40 bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300 transition-all duration-300">
                              Already {u.role}
                            </span>)}
                        </div>
                      </td>
                      <td>
                        <span className={`badge badge-xs font-semibold ${u.approvalStatus === 'PENDING'
                    ? 'badge-warning'
                    : u.approvalStatus === 'REJECTED'
                        ? 'badge-error'
                        : 'badge-success badge-soft'}`}>
                          {u.approvalStatus ?? 'APPROVED'}
                        </span>
                      </td>
                      <td>
                        <span className={`badge badge-xs ${u.isEmailVerified ? 'badge-success badge-soft' : 'badge-ghost'}`}>
                          {u.isEmailVerified ? 'Verified' : 'Unverified'}
                        </span>
                      </td>
                      <td>
                        <span className={`badge badge-xs ${u.isActive ? 'badge-success' : 'badge-ghost'}`}>
                          {u.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                    </tr>);
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>)}

      {canEdit && (<div className="card border border-base-content/10 bg-base-200 shadow">
          <div className="card-body p-5">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ClipboardList className="h-4 w-4 text-primary"/>
                <h2 className="card-title text-sm">Recent Audit Logs</h2>
              </div>

              <div className="relative" data-audit-export="">
                <button
                  type="button"
                  aria-expanded={exportOpen}
                  onClick={() => {
                    setExportError(null);
                    setExportOpen((prev) => !prev);
                  }}
                  className="btn btn-outline btn-primary btn-xs h-8 min-h-8 gap-1.5 rounded-xl px-3 font-semibold"
                >
                  <Download className="h-3.5 w-3.5"/>
                  Export / Download
                  <ChevronDown className={`h-3.5 w-3.5 transition-transform duration-200 ${exportOpen ? 'rotate-180' : ''}`}/>
                </button>

                {exportOpen && (<div className="clay-card animate-page-enter absolute right-0 top-full z-40 mt-2.5 w-80 sm:w-96 p-4">
                    <div className="mb-3 flex items-center justify-between">
                      <div>
                        <p className="text-xs font-bold">Export Audit Logs</p>
                        <p className="text-[11px] opacity-70">Download all actions for selected duration</p>
                      </div>
                      <button type="button" aria-label="Close export menu" onClick={() => setExportOpen(false)} className="btn btn-ghost btn-circle btn-xs">
                        <X className="h-3.5 w-3.5"/>
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                      {[
                        { value: 'custom', label: 'Date to Date' },
                        { value: '1m', label: '1 Month' },
                        { value: '3m', label: '3 Months' },
                        { value: '6m', label: '6 Months' },
                      ].map((opt) => (<button
                          key={opt.value}
                          type="button"
                          onClick={() => {
                            setExportError(null);
                            setExportDuration(opt.value);
                          }}
                          className={`btn btn-xs h-8 rounded-lg font-medium ${
                            exportDuration === opt.value
                              ? 'btn-primary text-white'
                              : 'btn-ghost border border-base-content/15'
                          }`}
                        >
                          {opt.label}
                        </button>))}
                    </div>

                    {exportDuration === 'custom' ? (<div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        <label className="form-control w-full">
                          <span className="label-text mb-1 inline-flex items-center gap-1 text-[11px] font-semibold opacity-80">
                            <Calendar className="h-3 w-3 text-primary"/>
                            From Date
                          </span>
                          <input
                            type="date"
                            value={exportFrom}
                            max={exportTo || todayIso}
                            onChange={(e) => {
                              setExportError(null);
                              setExportFrom(e.target.value);
                            }}
                            className="input input-bordered input-xs h-8 w-full"
                          />
                        </label>

                        <label className="form-control w-full">
                          <span className="label-text mb-1 inline-flex items-center gap-1 text-[11px] font-semibold opacity-80">
                            <Calendar className="h-3 w-3 text-primary"/>
                            To Date
                          </span>
                          <input
                            type="date"
                            value={exportTo}
                            min={exportFrom}
                            max={todayIso}
                            onChange={(e) => {
                              setExportError(null);
                              setExportTo(e.target.value);
                            }}
                            className="input input-bordered input-xs h-8 w-full"
                          />
                        </label>
                      </div>) : (<p className="mt-3 rounded-xl border border-base-content/10 bg-base-300/60 px-3 py-2 text-[11px] opacity-80">
                        Includes all audit actions recorded over the{' '}
                        <strong>
                          {exportDuration === '1m' ? 'last 1 month' : exportDuration === '3m' ? 'last 3 months' : 'last 6 months'}
                        </strong>
                        .
                      </p>)}

                    {exportError && (<div role="alert" className="alert alert-error alert-soft mt-2.5 py-1.5 text-[11px]">
                        <span>{exportError}</span>
                      </div>)}

                    <div className="mt-3 flex justify-end gap-2">
                      <button type="button" onClick={() => setExportOpen(false)} className="btn btn-ghost btn-xs h-8 px-3">
                        Cancel
                      </button>
                      <button type="button" disabled={exporting} onClick={handleExportAuditLogs} className="btn btn-primary btn-xs h-8 gap-1.5 px-3 font-semibold">
                        {exporting ? (<span className="loading loading-spinner loading-xs"/>) : (<Download className="h-3.5 w-3.5"/>)}
                        {exporting ? 'Downloading...' : 'Download CSV'}
                      </button>
                    </div>
                  </div>)}
              </div>
            </div>
            <div className="overflow-x-auto lg:overflow-visible">
              <table className="table table-zebra table-xs">
                <thead>
                  <tr>
                    <th>Time</th>
                    <th>Action</th>
                    <th>Entity</th>
                    <th>Details</th>
                  </tr>
                </thead>
                <tbody>
                  {auditLogs.map((log) => (<tr key={log.id}>
                      <td className="whitespace-nowrap opacity-70">
                        {new Date(log.createdAt).toLocaleString()}
                      </td>
                      <td>
                        <span className={`badge badge-xs font-semibold ${log.action === 'ROLE_APPLICATION_PENDING'
                    ? 'badge-warning'
                    : log.action === 'ROLE_APPLICATION_APPROVED'
                        ? 'badge-success'
                        : log.action === 'ROLE_APPLICATION_REJECTED'
                            ? 'badge-error'
                            : 'badge-ghost'}`}>
                          {log.action}
                        </span>
                      </td>
                      <td className="opacity-80">{log.entityType}</td>
                      <td className="max-w-xs truncate opacity-70">
                        {JSON.stringify(log.metadataJson ?? {})}
                      </td>
                    </tr>))}
                  {auditLogs.length === 0 && (<tr>
                      <td colSpan={4} className="text-center opacity-60">
                        No audit events recorded yet.
                      </td>
                    </tr>)}
                </tbody>
              </table>
            </div>
          </div>
        </div>)}
    </div>);
}
