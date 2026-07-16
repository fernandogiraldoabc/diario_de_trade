import { useAuth } from "@workspace/replit-auth-web";
import { Redirect, useRoute, type RouteProps } from "wouter";
import { Skeleton } from "@/components/ui/skeleton";

export function ProtectedRoute({ component: Component, path }: RouteProps) {
  const { isAuthenticated, isLoading } = useAuth();
  const [, params] = useRoute(path ?? "");

  if (isLoading) {
    return (
      <div className="flex-1 flex items-center justify-center p-8">
        <div className="space-y-4 w-full max-w-md">
          <Skeleton className="h-8 w-3/4" />
          <Skeleton className="h-32 w-full" />
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Redirect to="/" />;
  }

  return <Component params={params ?? {}} />;
}
