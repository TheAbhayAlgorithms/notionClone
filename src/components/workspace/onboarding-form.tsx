"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const WORKSPACE_ICONS = ["📝", "🚀", "📚", "🧠", "⚡", "🌿", "🏢", "✨"];

export function OnboardingForm({ userName }: { userName: string }) {
  const router = useRouter();
  const [name, setName] = React.useState("");
  const [icon, setIcon] = React.useState("📝");
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;

    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/workspaces", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: trimmed, icon }),
      });

      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error ?? "Failed to create workspace");
      }

      const data = (await res.json()) as { workspace: { id: string } };
      router.push(`/w/${data.workspace.id}`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
      setLoading(false);
    }
  }

  return (
    <Card className="w-full max-w-sm" data-testid="onboarding-card">
      <CardHeader className="text-center">
        <CardTitle className="text-2xl">Welcome, {userName.split(" ")[0] ?? userName}!</CardTitle>
        <CardDescription>Create your personal workspace to get started.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label>Icon</Label>
            <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Workspace icon">
              {WORKSPACE_ICONS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => setIcon(emoji)}
                  aria-label={`Select icon ${emoji}`}
                  aria-checked={icon === emoji}
                  role="radio"
                  className={`flex h-9 w-9 items-center justify-center rounded-md border text-lg transition-colors cursor-pointer ${
                    icon === emoji
                      ? "border-foreground bg-accent"
                      : "border-border hover:bg-accent/50"
                  }`}
                >
                  {emoji}
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="workspace-name">Workspace name</Label>
            <Input
              id="workspace-name"
              name="workspace-name"
              placeholder="Personal Workspace"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              data-testid="workspace-name-input"
            />
          </div>
          {error && <p className="text-sm text-red-500">{error}</p>}
          <Button
            type="submit"
            className="w-full"
            disabled={loading}
            data-testid="create-workspace-submit"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            Create Workspace
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
