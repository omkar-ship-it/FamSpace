import type { Metadata } from "next";
import { CONTACT, Doc, UPDATED } from "@/components/Doc";

export const metadata: Metadata = { title: "Privacy · FamCircle", description: "What FamCircle collects, why, and how to delete it." };

export default function Privacy() {
  return (
    <Doc title="Privacy policy" lead={`FamCircle helps families see that everyone got home and share the little moments of the day. This page explains what we collect, why, who it's shared with, and how to delete it. Last updated ${UPDATED}.`}>
      <div className="note">The short version: what you share goes only to the people in your circles. We don&rsquo;t sell your data, show ads or track you across other apps, and you can delete your account and everything in it from the app at any time.</div>

      <h2>What we collect</h2>
      <ul>
        <li><b>Your phone number</b>, to sign you in with a one-time code.</li>
        <li><b>Your name and photo</b>, so your family recognises you.</li>
        <li><b>Your location</b>, only while location sharing is on. With your permission this includes when the app is closed (&ldquo;background location&rdquo;), so your circle can see you got home and get arrival and departure alerts for places like Home or School. We keep your latest position, not a history of everywhere you&rsquo;ve been (drives, below, are the one exception, kept two weeks). You can pause sharing or turn it off for any circle at any time.</li>
        <li><b>Battery level and whether your phone is charging</b>, shown next to your name so family know why you might be unreachable.</li>
        <li><b>Drives</b>, only while you&rsquo;re moving faster than about 25 km/h with location sharing on. For each drive we keep where it started and ended, a simplified route, how long it took, the distance and the top speed, for <b>two weeks</b>, then delete it. Your circles see your drives only if you turn on &ldquo;Show my drives&rdquo; for that circle; you can mark a drive &ldquo;I was a passenger&rdquo; or delete it. Drives are never sold or shared with anyone outside your circles, such as insurers or advertisers.</li>
        <li><b>Screen time</b>, only if you turn it on in the app. On Android, with the &ldquo;Usage access&rdquo; permission you grant, we read how long you used each app each day, its category, how often you picked up your phone, your longest stretch of use and time used late at night. On iPhone, Apple&rsquo;s Screen Time tells the app roughly how long you used the apps you choose, in 15-minute steps; app names never leave your iPhone. We never see what you do inside an app. Only you see it until you choose &ldquo;Show to my family&rdquo;; then your circles see your daily total as a ring and on your profile. You can hide it again, or turn screen time off, at any time. We keep the last two weeks.</li>
        <li><b>What you post</b>: messages, photos, voice notes, links, replies, reactions, check-ins, SOS alerts, surprises, places and calendar plans.</li>
        <li><b>A notification token</b> for your device, so we can send you alerts.</li>
      </ul>
      <p>We don&rsquo;t collect your contacts, and we don&rsquo;t use advertising identifiers or third-party analytics.</p>

      <h2>Who can see it</h2>
      <p>Only the people in the circles you belong to. Location is shown only in circles where your sharing is on. A post shared with chosen people is visible only to them. A surprise stays sealed until the time you set.</p>

      <h2>Why we use it</h2>
      <p>Only to run FamCircle for you and your family: signing in, showing the map and feed, sending alerts, and keeping the service secure. We never sell personal data or use it for advertising.</p>

      <h2>Services we rely on</h2>
      <p>These companies process data on our behalf, only to provide FamCircle:</p>
      <ul>
        <li><b>Vercel</b>: hosting and storage of photos and voice notes.</li>
        <li><b>Neon</b>: our database, in Singapore.</li>
        <li><b>MSG91</b>: sending sign-in codes by SMS.</li>
        <li><b>Mapbox</b>: maps and place search.</li>
        <li><b>Expo, Google Firebase Cloud Messaging and Apple Push Notification service</b>: delivering notifications.</li>
      </ul>
      <p>When you share a link, our server fetches that page to show a preview.</p>

      <h2>How long we keep it</h2>
      <p>For as long as you have an account. When you delete a post, it&rsquo;s gone. When you delete your account, your profile, posts, photos, voice notes, replies, reactions, plans, location, drives, screen time, devices and sign-ins are deleted straight away; copies in our database backups are overwritten within 30 days. Circles you shared carry on for the other members, without you.</p>

      <h2>Deleting your account</h2>
      <p>In the app, open <b>You → Delete account</b>. There&rsquo;s more on our <a href="/delete-account">account deletion page</a>, including how to ask us to do it for you.</p>

      <h2>Children</h2>
      <p>FamCircle is made for families. Children should use it only with a parent or guardian who is in the same circle and who decides what is shared. A parent or guardian can ask us to delete a child&rsquo;s account by writing to us.</p>

      <h2>Security</h2>
      <p>Everything travels over encrypted connections (HTTPS). Sign-in codes are stored only in hashed form, and sign-in on the phone is kept in the device&rsquo;s secure storage.</p>

      <h2>Your rights</h2>
      <p>You can see and change your information in the app, download what you posted by asking us, and delete your account at any time. Write to <a href={`mailto:${CONTACT}`}>{CONTACT}</a> with any question or request and we&rsquo;ll reply within 30 days.</p>

      <h2>Changes</h2>
      <p>If we change this policy in a way that matters, we&rsquo;ll tell you in the app before it takes effect.</p>
    </Doc>
  );
}
