import Avatar from "@components/ui/Avatar";

/**
 * A group's face (boards People, GroupRoomPhone): up to four of the people in
 * it, two by two, in the space one person's face takes.
 */
export default function FaceGrid({ people, size = 48, className = "" }: { people: { username: string; avatarUrl: string | null }[]; size?: number; className?: string }) {
  const each = Math.floor((size - 2) / 2);
  return (
    <span aria-hidden className={`grid shrink-0 grid-cols-2 content-center justify-items-center gap-0.5 ${className}`} style={{ width: size, height: size }}>
      {people.slice(0, 4).map((p) => (
        <Avatar key={p.username} src={p.avatarUrl} name={p.username} size={each} />
      ))}
    </span>
  );
}
