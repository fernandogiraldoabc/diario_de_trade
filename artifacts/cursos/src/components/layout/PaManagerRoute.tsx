import { useAuth } from "@workspace/replit-auth-web";
import { useUserRole } from "@/hooks/use-user-role";
import { Redirect, useRoute, type RouteProps } from "wouter";
import { Skeleton } from "@/components/ui/skeleton";

/** Allows admin OR tutor. Does not alter TutorRoute's tutor-only rule. */
export function PaManagerRoute({ component: Component, path }: RouteProps) {
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const { data: role, isLoading: roleLoading } = useUserRole();
  const [, params] = useRoute(path ?? "");

  if (authLoading || (isAuthenticated && roleLoading)) {
    return (
      <div className="flex-1 flex items-center justify-center p-8">
        <div className="space-y-4 w-full max-w-md">
          <Skeleton className="h-8 w-1/2" />
          <Skeleton className="h-64 w-full" />
        </div>
      </div>
    );
  }
  if (!isAuthenticated) return <Redirect to="/" />;
  if (role !== "admin" && role !== "tutor") return <Redirect to="/biblioteca-pa" />;
  if (!Component) return null;
  return <Component params={params ?? {}} />;
}
