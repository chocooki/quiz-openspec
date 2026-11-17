// 頂部列左側標誌：方形「答」＋「課堂搶答」＋角色（UI_SPEC §4.1）
export function Brand({ role }: { role?: string }) {
  return (
    <span className="brand">
      <span className="logo" aria-hidden="true">答</span>
      <span className="brand-name">課堂搶答</span>
      {role && <span className="brand-role">{role}</span>}
    </span>
  );
}
