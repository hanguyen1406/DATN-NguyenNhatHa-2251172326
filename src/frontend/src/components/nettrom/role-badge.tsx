export default function RoleBadge({ role }: { role: string }) {
  const normalized = role.replace(/^ROLE_/, "").toUpperCase();
  const admin = normalized === "ADMIN" || role === "Quản trị viên";
  const author = normalized === "AUTHOR" || role === "Tác giả";
  if (!admin && !author) return null;

  return (
    <div
      className={`shrink-0 whitespace-nowrap rounded-sm px-1.5 py-0.5 align-middle text-[10px] font-bold ${
        admin
          ? "bg-[#FDBF00]/50 text-[#CC1E0D] dark:bg-[#CC1E0D]/50 dark:text-[#FDBF00]"
          : "bg-primary/15 text-primary"
      }`}
    >
      {admin ? "ADMIN" : "TÁC GIẢ"}
    </div>
  );
}
