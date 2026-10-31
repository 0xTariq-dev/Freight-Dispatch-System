import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@workspace/askolo-design-system/components/reui/ui/alert-dialog";
import { Button } from "@workspace/askolo-design-system/components/reui/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@workspace/askolo-design-system/components/reui/ui/dialog";
import { Input } from "@workspace/askolo-design-system/components/reui/ui/input";
import { useLanguage } from "@/i18n";

type Permissions = Record<string, string[]>;
type Role = { id: number; roleKey: string; name: string; description: string; isSystem: boolean; permissions: Permissions };
type StaffUser = {
  id: string;
  username: string | null;
  email: string | null;
  firstName: string | null;
  lastName: string | null;
  role: string;
  modulePermissions: Permissions | null;
  isActive: boolean;
  createdAt?: string;
};
type AccessControlData = { roles: Role[]; users: StaffUser[] };

const modules = [
  ["dashboard", "Dashboard", "لوحة المعلومات"],
  ["deliveries", "Shipments", "الشحنات"],
  ["clients", "Clients", "العملاء"],
  ["inventory", "Inventory", "المخزون"],
  ["receipts", "Receipts", "الإيصالات"],
  ["reports", "Reports", "التقارير"],
  ["reconciliation", "Reconciliation", "التسوية المالية"],
] as const;
const actions = [
  ["view", "View", "عرض"],
  ["create", "Create", "إنشاء"],
  ["edit", "Edit", "تعديل"],
  ["delete", "Delete", "حذف"],
  ["issue", "Issue", "إصدار"],
  ["mark_paid", "Mark paid", "تسجيل الدفع"],
  ["refund", "Refund", "استرداد"],
  ["approve", "Approve", "اعتماد"],
  ["import", "Import", "استيراد"],
  ["reconcile", "Reconcile", "مطابقة"],
] as const;
const blankPermissions = (): Permissions => ({});
const selectedActions = (permissions: Permissions, module: string) => permissions[module] ?? [];

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    credentials: "include",
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || "Request failed");
  return body as T;
}

function PermissionMatrix({
  value,
  onChange,
  locale,
  prefix,
}: {
  value: Permissions;
  onChange: (value: Permissions) => void;
  locale: "ar" | "en";
  prefix: string;
}) {
  const toggle = (module: string, action: string, checked: boolean) => {
    const current = new Set(value[module] ?? []);
    if (checked) current.add(action);
    else current.delete(action);
    const next = { ...value };
    if (current.size) next[module] = [...current];
    else delete next[module];
    onChange(next);
  };
  return <div className="permission-matrix-wrap"><div className="permission-matrix">
    <div className="permission-matrix-head">
      <span>{locale === "ar" ? "الوحدة" : "Module"}</span>
      {actions.map(([key, en, ar]) => <span key={key}>{locale === "ar" ? ar : en}</span>)}
    </div>
    {modules.map(([module, en, ar]) => <div className="permission-matrix-row" key={module}>
      <strong>{locale === "ar" ? ar : en}</strong>
      {actions.map(([action]) => {
        const id = `${prefix}-permission-${module}-${action}`;
        return <label className="permission-checkbox" key={id} htmlFor={id}>
          <input
            id={id}
            type="checkbox"
            checked={selectedActions(value, module).includes(action)}
            onChange={(event) => toggle(module, action, event.target.checked)}
          />
        </label>;
      })}
    </div>)}
  </div></div>;
}

export default function AccessControlPage() {
  const { locale } = useLanguage();
  const isArabic = locale === "ar";
  const [data, setData] = useState<AccessControlData>({ roles: [], users: [] });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [roleName, setRoleName] = useState("");
  const [roleDescription, setRoleDescription] = useState("");
  const [roleDraft, setRoleDraft] = useState<Permissions>({});
  const [editingRole, setEditingRole] = useState<Role | null>(null);
  const [deleteRoleOpen, setDeleteRoleOpen] = useState(false);
  const [userDraft, setUserDraft] = useState<Permissions>({});
  const [editingUser, setEditingUser] = useState<StaffUser | null>(null);
  const [userOpen, setUserOpen] = useState(false);
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [password, setPassword] = useState("");
  const [roleKey, setRoleKey] = useState("operations");
  const [active, setActive] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setData(await requestJson<AccessControlData>("/api/admin/access-control"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load access settings");
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const resetUserForm = () => {
    setEditingUser(null);
    setUsername("");
    setEmail("");
    setFirstName("");
    setLastName("");
    setPassword("");
    setRoleKey("operations");
    setUserDraft(blankPermissions());
    setActive(true);
  };
  const openCreateUser = () => {
    resetUserForm();
    setUserOpen(true);
    setNotice("");
  };
  const openEditUser = (user: StaffUser) => {
    setEditingUser(user);
    setUsername(user.username ?? "");
    setEmail(user.email ?? "");
    setFirstName(user.firstName ?? "");
    setLastName(user.lastName ?? "");
    setPassword("");
    setRoleKey(user.role);
    setUserDraft(user.modulePermissions ?? data.roles.find((role) => role.roleKey === user.role)?.permissions ?? {});
    setActive(user.isActive);
    setUserOpen(true);
    setNotice("");
  };

  const saveRole = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (editingRole) {
        await requestJson(`/api/admin/roles/${encodeURIComponent(editingRole.roleKey)}`, {
          method: "PATCH",
          body: JSON.stringify({ name: roleName, description: roleDescription, permissions: roleDraft }),
        });
        setNotice(isArabic ? "تم تحديث الدور المخصص." : "Custom role updated.");
      } else {
        await requestJson("/api/admin/roles", {
          method: "POST",
          body: JSON.stringify({ name: roleName, description: roleDescription, permissions: roleDraft }),
        });
        setNotice(isArabic ? "تم إنشاء الدور المخصص." : "Custom role created.");
      }
      setRoleName("");
      setRoleDescription("");
      setRoleDraft(blankPermissions());
      setEditingRole(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save role");
    } finally {
      setBusy(false);
    }
  };

  const saveUser = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (editingUser) {
        const body: Record<string, unknown> = {
          firstName,
          lastName,
          role: roleKey,
          modulePermissions: userDraft,
          isActive: active,
        };
        if (password) body.password = password;
        await requestJson(`/api/admin/users/${encodeURIComponent(editingUser.id)}`, {
          method: "PATCH",
          body: JSON.stringify(body),
        });
        setNotice(isArabic ? "تم تحديث حساب المستخدم." : "User account updated.");
      } else {
        await requestJson("/api/admin/users", {
          method: "POST",
          body: JSON.stringify({
            username,
            email,
            firstName,
            lastName,
            password,
            role: roleKey,
            modulePermissions: userDraft,
          }),
        });
        setNotice(isArabic ? "تم إنشاء الحساب مسبقاً." : "Pre-provisioned account created.");
      }
      setUserOpen(false);
      resetUserForm();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save user");
    } finally {
      setBusy(false);
    }
  };

  const deleteRole = async () => {
    if (!editingRole) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await requestJson(`/api/admin/roles/${encodeURIComponent(editingRole.roleKey)}`, { method: "DELETE" });
      setDeleteRoleOpen(false);
      setEditingRole(null);
      setRoleName("");
      setRoleDescription("");
      setRoleDraft({});
      setNotice(isArabic ? "تم حذف الدور المخصص." : "Custom role deleted.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to delete role");
      setDeleteRoleOpen(false);
    } finally {
      setBusy(false);
    }
  };

  const t = (ar: string, en: string) => isArabic ? ar : en;
  return <div className="page-enter access-page" dir={isArabic ? "rtl" : "ltr"}>
    <div className="toolbar access-toolbar">
      <div><span className="eyebrow">{t("إعدادات الفريق", "Team settings")}</span><h1>{t("إدارة الأدوار والصلاحيات", "Roles and permissions")}</h1></div>
      <Button type="button" onClick={openCreateUser}>{t("إضافة حساب", "Add account")}</Button>
    </div>
    {error && <div role="alert" className="notice notice-error">{error}</div>}
    {notice && <div role="status" className="notice notice-success">{notice}</div>}
    {loading ? <div className="compact-empty">{t("جارٍ تحميل إعدادات الوصول…", "Loading access settings…")}</div> : <>
      <section className="access-role-section">
        <div className="panel-heading"><div><h2>{t("الأدوار", "Roles")}</h2><p className="muted">{t("الأدوار الأساسية ثابتة؛ يمكن إنشاء أدوار مخصصة بصلاحيات لكل وحدة.", "Built-in roles are fixed; custom roles can define permissions for each module.")}</p></div></div>
        <div className="access-role-grid">
          {data.roles.map((role) => <button
            type="button"
            className={`access-role-card${editingRole?.roleKey === role.roleKey ? " is-selected" : ""}`}
            key={role.roleKey}
            onClick={() => {
              setEditingRole(role.isSystem ? null : role);
              setRoleName(role.isSystem ? "" : role.name);
              setRoleDescription(role.isSystem ? "" : role.description);
              setRoleDraft(role.permissions);
            }}
          >
            <strong>{role.name}</strong><span>{role.description}</span>
            <small>{role.isSystem ? t("دور أساسي", "Built-in role") : t("دور مخصص", "Custom role")}</small>
          </button>)}
        </div>
        <form className="access-editor" onSubmit={saveRole}>
          <div className="access-editor-heading">
            <div><h3>{editingRole ? t(`تعديل: ${editingRole.name}`, `Edit: ${editingRole.name}`) : t("إنشاء دور مخصص", "Create a custom role")}</h3>
              <p>{t("اختر الصلاحيات لكل وحدة. تُطبّق تغييرات الدور على المستخدمين المرتبطين به.", "Choose module permissions. Role changes apply to assigned users.")}</p></div>
            {editingRole && <Button type="button" variant="outline" onClick={() => { setEditingRole(null); setRoleName(""); setRoleDescription(""); setRoleDraft({}); }}>{t("دور جديد", "New role")}</Button>}
          </div>
          <div className="form-grid">
            <label>{t("اسم الدور", "Role name")}<Input required minLength={2} maxLength={60} value={roleName} onChange={(event) => setRoleName(event.target.value)} /></label>
            <label>{t("الوصف", "Description")}<Input maxLength={240} value={roleDescription} onChange={(event) => setRoleDescription(event.target.value)} /></label>
          </div>
          <PermissionMatrix value={roleDraft} onChange={setRoleDraft} locale={locale} prefix="role" />
          <div className="modal-actions">
            {editingRole && <Button type="button" variant="destructive" onClick={() => setDeleteRoleOpen(true)} disabled={busy}>{t("حذف الدور", "Delete role")}</Button>}
            <Button type="submit" disabled={busy}>{busy ? t("جارٍ الحفظ…", "Saving…") : editingRole ? t("حفظ الدور", "Save role") : t("إنشاء الدور", "Create role")}</Button>
          </div>
        </form>
      </section>

      <section className="access-users-section">
        <div className="panel-heading"><div><h2>{t("حسابات الفريق", "Staff accounts")}</h2><p className="muted">{t("الحسابات تُجهّز مسبقاً ويمكنها تسجيل الدخول باسم المستخدم أو البريد الإلكتروني.", "Accounts are pre-provisioned and can sign in with username or email.")}</p></div></div>
        <div className="access-user-table-wrap">
          <table className="access-user-table">
            <thead><tr><th>{t("المستخدم", "User")}</th><th>{t("الدور", "Role")}</th><th>{t("الوحدات الممنوحة", "Granted modules")}</th><th>{t("الحالة", "Status")}</th><th>{t("إجراء", "Action")}</th></tr></thead>
            <tbody>{data.users.map((user) => <tr key={user.id}>
              <td><strong>{user.firstName || user.username || user.email}</strong><small>{user.email} · @{user.username}</small></td>
              <td>{data.roles.find((role) => role.roleKey === user.role)?.name ?? user.role}</td>
              <td>{Object.keys(user.modulePermissions ?? data.roles.find((role) => role.roleKey === user.role)?.permissions ?? {}).length}</td>
              <td><span className={`access-state${user.isActive ? " active" : ""}`}>{user.isActive ? t("نشط", "Active") : t("معطل", "Disabled")}</span></td>
              <td><Button type="button" variant="outline" size="sm" onClick={() => openEditUser(user)}>{t("إدارة", "Manage")}</Button></td>
            </tr>)}</tbody>
          </table>
          {!data.users.length && <div className="compact-empty">{t("لا توجد حسابات.", "No accounts yet.")}</div>}
        </div>
      </section>
    </>}

    <Dialog open={userOpen} onOpenChange={setUserOpen}>
      <DialogContent className="access-modal">
        <DialogHeader>
          <DialogTitle>{editingUser ? t("إدارة الحساب", "Manage account") : t("إنشاء حساب مسبق", "Pre-provision account")}</DialogTitle>
          <DialogDescription>{t("إدارة بيانات الدخول والدور والصلاحيات الخاصة بالحساب.", "Manage login details, role, and account-specific permissions.")}</DialogDescription>
        </DialogHeader>
        <form className="access-user-form" onSubmit={saveUser}>
          {error && <p className="form-error" role="alert">{error}</p>}
          {!editingUser && <div className="form-grid">
            <label>{t("اسم المستخدم", "Username")}<Input required minLength={3} maxLength={40} value={username} onChange={(event) => setUsername(event.target.value)} autoComplete="off" /></label>
            <label>{t("البريد الإلكتروني", "Email")}<Input required type="email" maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} /></label>
          </div>}
          <div className="form-grid">
            <label>{t("الاسم الأول", "First name")}<Input required value={firstName} onChange={(event) => setFirstName(event.target.value)} /></label>
            <label>{t("اسم العائلة", "Last name")}<Input value={lastName} onChange={(event) => setLastName(event.target.value)} /></label>
            <label>{editingUser ? t("كلمة مرور جديدة (اختياري)", "New password (optional)") : t("كلمة المرور الأولية", "Initial password")}<Input type="password" required={!editingUser} minLength={12} maxLength={128} autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} /></label>
            <label>{t("الدور", "Role")}<select value={roleKey} onChange={(event) => { setRoleKey(event.target.value); setUserDraft(data.roles.find((role) => role.roleKey === event.target.value)?.permissions ?? {}); }}>{data.roles.map((role) => <option key={role.roleKey} value={role.roleKey}>{role.name}</option>)}</select></label>
          </div>
          {editingUser && <label className="access-active-toggle"><input type="checkbox" checked={active} onChange={(event) => setActive(event.target.checked)} />{t("الحساب نشط", "Account active")}</label>}
          <div><h3>{t("صلاحيات هذا الحساب", "Account permissions")}</h3><p className="muted">{t("تُطبّق هذه المصفوفة على هذا الحساب فقط.", "These permissions override the role template for this account.")}</p></div>
          <PermissionMatrix value={userDraft} onChange={setUserDraft} locale={locale} prefix="user" />
          <div className="modal-actions"><Button type="button" variant="outline" onClick={() => setUserOpen(false)}>{t("إلغاء", "Cancel")}</Button><Button type="submit" disabled={busy}>{busy ? t("جارٍ الحفظ…", "Saving…") : t("حفظ الحساب", "Save account")}</Button></div>
        </form>
      </DialogContent>
    </Dialog>
    <AlertDialog open={deleteRoleOpen} onOpenChange={setDeleteRoleOpen}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("حذف الدور المخصص؟", "Delete this custom role?")}</AlertDialogTitle>
          <AlertDialogDescription>{t("لا يمكن حذف دور ما زال مرتبطاً بحسابات مستخدمين.", "A role assigned to any staff account cannot be deleted.")}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t("إلغاء", "Cancel")}</AlertDialogCancel>
          <AlertDialogAction onClick={() => void deleteRole()}>{t("حذف الدور", "Delete role")}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>;
}
