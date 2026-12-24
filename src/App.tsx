import WixReplica from './WixReplica';
import StoreAdmin, { LocalSpinConverter } from './StoreAdmin';
import LegacyApp from './LegacyApp';
import OrderAdmin from './OrderAdmin';

export default function App() {
  const path = window.location.pathname;
  if (/^\/admin(?:\/orders)?\/?$/.test(path)) return <OrderAdmin />;
  if (/^\/admin\/360-converter\/?$/.test(path)) return <LocalSpinConverter />;
  if (/^\/admin(\/|$)/.test(path)) return <StoreAdmin />;
  if (/^\/(order-confirmation|page)(\/|$)/.test(path)) {
    return <LegacyApp />;
  }
  return <WixReplica />;
}

