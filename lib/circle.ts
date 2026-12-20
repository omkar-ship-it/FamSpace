import { randomInt } from "crypto";
import { and, desc, eq, gt, isNull } from "drizzle-orm";
import { db } from "./db";
import { circles, invites, locations, memberships, places, posts, presence, users } from "./db/schema";
import { latestFor } from "./screen";

/** Six characters, no look-alikes (no 0/O, 1/I/L), easy to read out over a call. */
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export async function newInvite(circleId: string, by: string) {
  for (let i = 0; i < 5; i++) {
    const code = Array.from({ length: 6 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
    try {
      await db.insert(invites).values({ code, circleId, createdBy: by, expiresAt: new Date(Date.now() + 7 * 864e5) });
      return code;
    } catch {
      /* collision: try another */
    }
  }
  throw new Error("Couldn't make an invite code.");
}

export async function liveInvite(circleId: string, by: string) {
  const [inv] = await db.select().from(invites).where(and(eq(invites.circleId, circleId), gt(invites.expiresAt, new Date(Date.now() + 864e5)))).orderBy(desc(invites.createdAt)).limit(1);
  return inv ? { code: inv.code, expiresAt: inv.expiresAt } : { code: await newInvite(circleId, by), expiresAt: new Date(Date.now() + 7 * 864e5) };
}

/** Everything the map and the circle screen need, in one read. */
export async function circleState(circleId: string, meId: string) {
  // One round of queries, all at once.
  const [[circle], rows, placeRows, here, [sos]] = await Promise.all([
    db.select().from(circles).where(eq(circles.id, circleId)).limit(1),
    db
      .select({ m: memberships, u: users, loc: locations })
      .from(memberships)
      .innerJoin(users, eq(users.id, memberships.userId))
      .leftJoin(locations, eq(locations.userId, memberships.userId))
      .where(eq(memberships.circleId, circleId))
      .orderBy(memberships.joinedAt),
    db.select().from(places).where(eq(places.circleId, circleId)).orderBy(places.createdAt),
    db.select({ placeId: presence.placeId, userId: presence.userId, since: presence.since }).from(presence).innerJoin(places, eq(places.id, presence.placeId)).where(eq(places.circleId, circleId)),
    db
      .select({ p: posts, u: users })
      .from(posts)
      .innerJoin(users, eq(users.id, posts.authorId))
      .where(and(eq(posts.circleId, circleId), eq(posts.kind, "sos"), isNull(posts.resolvedAt), gt(posts.createdAt, new Date(Date.now() - 12 * 3600e3))))
      .orderBy(desc(posts.createdAt))
      .limit(1),
  ]);
  // Screen time shows only for people who share it with this circle (and always your own).
  const screens = await latestFor(rows.filter(({ m, u }) => m.screenShare || u.id === meId).map(({ u }) => u.id));
  const now = new Date();
  const members = rows.map(({ m, u, loc }) => {
    const paused = Boolean(u.pausedUntil && u.pausedUntil > now);
    const visible = (m.sharing && !paused) || u.id === meId;
    const at = here.find((h) => h.userId === u.id);
    const place = at ? placeRows.find((p) => p.id === at.placeId) : null;
    return {
      id: u.id,
      name: u.name ?? "New member",
      nickname: m.nickname,
      photoUrl: u.photoUrl,
      hue: u.hue,
      phone: u.phone,
      role: m.role,
      sharing: m.sharing && !paused,
      paused,
      pausedUntil: paused ? u.pausedUntil : null,
      location: visible && loc ? { lat: loc.lat, lng: loc.lng, accuracy: loc.accuracy, speed: loc.speed, battery: loc.battery, charging: loc.charging, updatedAt: loc.updatedAt } : null,
      place: visible && place ? { id: place.id, name: place.name, kind: place.kind, since: at!.since } : null,
      /** Their latest day of screen time, if they share it: the ring around their face. */
      screen: screens.get(u.id) ?? null,
    };
  });
  const me = rows.find((r) => r.u.id === meId)!.m;
  return {
    circle: { id: circle.id, name: circle.name, emoji: circle.emoji, speedAlert: circle.speedAlert },
    role: me.role,
    sharing: me.sharing,
    screenShare: me.screenShare,
    driveShare: me.driveShare,
    members,
    places: placeRows.map((p) => ({ id: p.id, name: p.name, kind: p.kind, lat: p.lat, lng: p.lng, radius: p.radius })),
    sos: sos ? { id: sos.p.id, by: sos.u.id, name: sos.u.name, lat: sos.p.lat, lng: sos.p.lng, at: sos.p.createdAt } : null,
  };
}
