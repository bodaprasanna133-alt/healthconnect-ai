
// @ts-expect-error AuthContext is a JavaScript module without a TypeScript declaration.
import { AuthProvider } from "./context/AuthContext";
// @ts-expect-error AppRoutes is a JSX module without a TypeScript declaration.
import AppRoutes from "./routes/AppRoutes";

export default function App() {
  return (
    <AuthProvider>
      <AppRoutes />
    </AuthProvider>
  );
}
