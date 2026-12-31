import { DoraemonApp } from "./components/DoraemonApp";
import { AndroidUpdateModal, UpdateProvider } from "./components/AndroidUpdateChecker";

export default function App() {
  return (
    <UpdateProvider>
      <DoraemonApp />
      <AndroidUpdateModal />
    </UpdateProvider>
  );
}
