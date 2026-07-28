import { useQuery } from "@tanstack/react-query";

export function useUserRole() {
  return useQuery({
    queryKey: ["user-role"],
    queryFn: async () => {
      const res = await fetch("/api/users/me", { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch user role");
      const data = await res.json();
      return data.role as "admin" | "student" | "tutor";
    },
    staleTime: 1000 * 60 * 5, // 5 minutes
    retry: false,
  });
}
