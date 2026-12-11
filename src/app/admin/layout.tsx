import '../../styles/admin.css';
import type { ReactNode } from 'react';

export default function AdminLayout({ children }: { children: ReactNode }) {
  return <div className="admin-body">{children}</div>;
}
