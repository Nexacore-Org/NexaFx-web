"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/components/providers/auth-provider";
import { queryKeys } from "@/lib/query-keys";
import type { User } from "@/types/user";

export interface UpdateProfileInput {
  firstName: string | null;
  lastName: string | null;
  phone?: string | null;
}

export function useUpdateProfile() {
  const queryClient = useQueryClient();
  const { user, setUser } = useAuth();

  return useMutation({
    mutationFn: async (input: UpdateProfileInput): Promise<User> => {
      const response = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(input),
      });
      if (!response.ok) {
        throw new Error("Failed to update profile");
      }
      const data = (await response.json()) as { user?: User };
      if (!data?.user) {
        throw new Error("Unexpected profile response");
      }
      return data.user;
    },
    onSuccess: (updatedUser) => {
      const mergedUser: User = {
        ...(user ?? {
          id: "",
          email: "",
          firstName: null,
          lastName: null,
        }),
        ...updatedUser,
        id: user?.id ?? updatedUser.id,
        email: user?.email ?? updatedUser.email,
      };

      setUser(mergedUser);
      queryClient.setQueryData(queryKeys.profile, mergedUser);
      queryClient.invalidateQueries({ queryKey: queryKeys.profile });
    },
  });
}
