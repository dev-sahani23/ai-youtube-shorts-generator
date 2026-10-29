
import * as React from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { User, KeyRound, Check, AlertCircle } from "lucide-react";
import { useAuth } from "../auth/auth-context.js";
import { apiClient } from "../../lib/api-client.js";
import { queryKeys } from "../../lib/query-keys.js";
import { Button } from "../../components/ui/button.js";
import { Input } from "../../components/ui/input.js";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "../../components/ui/card.js";
import type { UserDTO } from "@youtube-short/shared";

export function SettingsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  // Profile Form State
  const [email, setEmail] = React.useState(user?.email || "");
  const [profileSuccess, setProfileSuccess] = React.useState(false);
  const [profileError, setProfileError] = React.useState<string | null>(null);

  // Password Form State
  const [currentPassword, setCurrentPassword] = React.useState("");
  const [newPassword, setNewPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [passwordSuccess, setPasswordSuccess] = React.useState(false);
  const [passwordError, setPasswordError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (user?.email) {
      setEmail(user.email);
    }
  }, [user]);

  // Update Profile Mutation
  const profileMutation = useMutation({
    mutationFn: async () => {
      const res = await apiClient.patch<{ user: UserDTO }>("/api/auth/me", { email });
      return res.user;
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(queryKeys.auth.me(), updated);
      setProfileSuccess(true);
      setProfileError(null);
      setTimeout(() => setProfileSuccess(false), 3000);
    },
    onError: (err: unknown) => {
      setProfileError(err instanceof Error ? err.message : "Failed to update profile");
      setProfileSuccess(false);
    },
  });

  // Change Password Mutation
  const passwordMutation = useMutation({
    mutationFn: async () => {
      await apiClient.post("/api/auth/change-password", {
        currentPassword,
        newPassword,
      });
    },
    onSuccess: () => {
      setPasswordSuccess(true);
      setPasswordError(null);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setTimeout(() => setPasswordSuccess(false), 3000);
    },
    onError: (err: unknown) => {
      setPasswordError(err instanceof Error ? err.message : "Failed to change password");
      setPasswordSuccess(false);
    },
  });

  const handleProfileSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    profileMutation.mutate();
  };

  const handlePasswordSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError(null);

    if (newPassword !== confirmPassword) {
      setPasswordError("New passwords do not match.");
      return;
    }
    if (newPassword.length < 8) {
      setPasswordError("New password must be at least 8 characters long.");
      return;
    }

    passwordMutation.mutate();
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white">Account Settings</h1>
        <p className="text-sm text-zinc-400 mt-1">
          Manage your personal profile and security preferences.
        </p>
      </div>

      {/* Profile Details Card */}
      <Card className="border-zinc-800 bg-zinc-900/80 shadow-md">
        <form onSubmit={handleProfileSubmit}>
          <CardHeader>
            <div className="flex items-center gap-2 text-red-500 font-semibold text-sm">
              <User className="h-4 w-4" />
              <span>Profile Information</span>
            </div>
            <CardTitle className="text-lg">Account Details</CardTitle>
            <CardDescription>Update your login email address and view role permissions.</CardDescription>
          </CardHeader>

          <CardContent className="space-y-4">
            {profileSuccess && (
              <div className="flex items-center gap-2 p-3 rounded-lg bg-emerald-950/60 border border-emerald-800 text-xs text-emerald-300">
                <Check className="h-4 w-4 shrink-0 text-emerald-400" />
                <span>Email updated successfully.</span>
              </div>
            )}
            {profileError && (
              <div className="flex items-center gap-2 p-3 rounded-lg bg-red-950/60 border border-red-800 text-xs text-red-300">
                <AlertCircle className="h-4 w-4 shrink-0 text-red-400" />
                <span>{profileError}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-400">Account ID</label>
              <Input value={user?.id || ""} disabled className="bg-zinc-950/60 border-zinc-800 text-zinc-500 font-mono text-xs" />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-300">Email Address</label>
              <Input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="bg-zinc-950 border-zinc-700"
                required
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-400">User Role</label>
              <Input value={user?.role || "USER"} disabled className="bg-zinc-950/60 border-zinc-800 text-zinc-400 capitalize" />
            </div>
          </CardContent>

          <CardFooter className="border-t border-zinc-800 pt-4 flex justify-end">
            <Button type="submit" size="sm" isLoading={profileMutation.isPending} className="bg-red-600 hover:bg-red-700 text-white">
              Save Changes
            </Button>
          </CardFooter>
        </form>
      </Card>

      {/* Change Password Card */}
      <Card className="border-zinc-800 bg-zinc-900/80 shadow-md">
        <form onSubmit={handlePasswordSubmit}>
          <CardHeader>
            <div className="flex items-center gap-2 text-red-500 font-semibold text-sm">
              <KeyRound className="h-4 w-4" />
              <span>Security</span>
            </div>
            <CardTitle className="text-lg">Change Password</CardTitle>
            <CardDescription>Ensure your account uses a secure password (min 8 characters).</CardDescription>
          </CardHeader>

          <CardContent className="space-y-4">
            {passwordSuccess && (
              <div className="flex items-center gap-2 p-3 rounded-lg bg-emerald-950/60 border border-emerald-800 text-xs text-emerald-300">
                <Check className="h-4 w-4 shrink-0 text-emerald-400" />
                <span>Password changed successfully.</span>
              </div>
            )}
            {passwordError && (
              <div className="flex items-center gap-2 p-3 rounded-lg bg-red-950/60 border border-red-800 text-xs text-red-300">
                <AlertCircle className="h-4 w-4 shrink-0 text-red-400" />
                <span>{passwordError}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-300">Current Password</label>
              <Input
                type="password"
                placeholder="••••••••"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="bg-zinc-950 border-zinc-700"
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-zinc-300">New Password</label>
                <Input
                  type="password"
                  placeholder="••••••••"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="bg-zinc-950 border-zinc-700"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-zinc-300">Confirm New Password</label>
                <Input
                  type="password"
                  placeholder="••••••••"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="bg-zinc-950 border-zinc-700"
                  required
                />
              </div>
            </div>
          </CardContent>

          <CardFooter className="border-t border-zinc-800 pt-4 flex justify-end">
            <Button
              type="submit"
              size="sm"
              variant="outline"
              isLoading={passwordMutation.isPending}
              className="text-zinc-200 border-zinc-700 hover:bg-zinc-800"
            >
              Update Password
            </Button>
          </CardFooter>
        </form>
      </Card>
    </div>
  );
}
