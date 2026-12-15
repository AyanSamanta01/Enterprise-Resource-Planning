import { Cpu, Database, RefreshCw, Shield, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { extractErrorMessage } from '../api/client';
import { erpApi } from '../api/endpoints';
import { useAuthRoles } from '../store/authStore';
import { Role, User } from '../types/erp';

export function AdminPage() {
  const { user, isAdmin, canEdit } = useAuthRoles();

  const [health, setHealth] = useState<{
    status: string;
    timestamp: string;
    services: {
      database: string;
      databaseEngine?: string;
      mlService: string;
      mlArtifacts: number;
      registeredModels?: number;
    };
  } | null>(null);
  const [users, setUsers] = useState<Array<User & { createdAt: string }>>([]);
  const [trainingAll, setTrainingAll] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function loadHealth() {
    try {
      const h = await erpApi.getHealth();
      setHealth(h);
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  }

  useEffect(() => {
    loadHealth();
    if (isAdmin) {
      erpApi
        .listUsers()
        .then(setUsers)
        .catch((err) => setError(extractErrorMessage(err)));
    }
  }, [isAdmin]);

  async function handleRoleChange(targetId: string, role: Role) {
    try {
      const updated = await erpApi.updateUserRole(targetId, role);
      setUsers((prev) => prev.map((u) => (u.id === targetId ? { ...u, role: updated.role } : u)));
      setMessage('User role updated.');
    } catch (err) {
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
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setTrainingAll(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">System Health &amp; Administration</h1>
          <p className="text-sm opacity-70">
            Service diagnostics, ML batch training, and role-based access control
          </p>
        </div>
        {canEdit && (
          <button
            onClick={handleBatchTrain}
            disabled={trainingAll}
            className="btn btn-primary btn-sm gap-2"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${trainingAll ? 'animate-spin' : ''}`} />
            {trainingAll ? 'Training All Models...' : 'Batch Retrain All ML Models'}
          </button>
        )}
      </div>

      {message && (
        <div role="alert" className="alert alert-success alert-soft text-xs">
          <span>{message}</span>
        </div>
      )}
      {error && (
        <div role="alert" className="alert alert-error alert-soft text-xs">
          <span>{error}</span>
        </div>
      )}

      <div className="stats stats-vertical sm:stats-horizontal w-full border border-base-content/10 bg-base-200 shadow">
        <div className="stat">
          <div className="stat-figure text-success">
            <Database className="h-5 w-5" />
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
            <Cpu className="h-5 w-5" />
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
            <Shield className="h-5 w-5" />
          </div>
          <div className="stat-title text-xs uppercase">Current Session</div>
          <div className="stat-value text-lg">{user?.role}</div>
          <div className="stat-desc">{user?.email}</div>
        </div>
      </div>

      {isAdmin && (
        <div className="card border border-base-content/10 bg-base-200 shadow">
          <div className="card-body p-5">
            <div className="mb-2 flex items-center gap-2">
              <Users className="h-4 w-4 text-primary" />
              <h2 className="card-title text-sm">RBAC User Management</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="table table-zebra table-sm">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Email</th>
                    <th>Role</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((u) => (
                    <tr key={u.id}>
                      <td className="font-medium">{u.name}</td>
                      <td className="opacity-70">{u.email}</td>
                      <td>
                        <select
                          value={u.role}
                          onChange={(e) => handleRoleChange(u.id, e.target.value as Role)}
                          className="select select-bordered select-xs"
                        >
                          <option value="ADMIN">ADMIN</option>
                          <option value="MANAGER">MANAGER</option>
                          <option value="VIEWER">VIEWER</option>
                        </select>
                      </td>
                      <td>
                        <span className={`badge badge-xs ${u.isActive ? 'badge-success' : 'badge-ghost'}`}>
                          {u.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      <div className="card border border-base-content/10 bg-base-200 p-5 text-xs opacity-80">
        <p className="font-semibold">
          B.Tech CSE Final Year Project (Group 49) — Internal Guide: Prof. Banani Saha
        </p>
        <p className="mt-1">
          Team: Ronit Rajak · Akash Paul · Suman Bera · Sahel Mallick · Roshni Shaw
        </p>
      </div>
    </div>
  );
}
