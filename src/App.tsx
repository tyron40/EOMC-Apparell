import WixReplica from './WixReplica';
import LegacyApp from './LegacyApp';
import AdminStudio from './AdminStudio';

export default function App() {
  const path = window.location.pathname.replace(/\/$/, '') || '/';
  if (/^\/admin(\/|$)/.test(path)) return <AdminStudio path={path}/>;
  if (/^\/(order-confirmation|page)(\/|$)/.test(path)) return <LegacyApp/>;
  return <WixReplica/>;
}
