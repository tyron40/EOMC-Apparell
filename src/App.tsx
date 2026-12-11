import WixReplica from './WixReplica';
import LegacyApp from './LegacyApp';

export default function App() {
  // Keep the original admin, account, and database routes intact on this preview branch.
  const path = window.location.pathname;
  if (/^\/(admin|login|register|checkout|order-confirmation|page)(\/|$)/.test(path)) {
    return <LegacyApp />;
  }
  return <WixReplica />;
}
