import type { Person } from "@/lib/sharing";

export function PersonName({ person }: { person: Person }) {
  return (
    <span className="min-w-0 wrap-anywhere">
      <span className="font-medium">{person.name}</span>
      {person.username && <span className="text-muted"> @{person.username}</span>}
    </span>
  );
}
