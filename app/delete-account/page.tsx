import type { Metadata } from "next";
import Link from "next/link";
import { CONTACT, Doc } from "@/components/Doc";

export const metadata: Metadata = { title: "Delete your account · FamCircle", description: "How to delete your FamCircle account and data." };

export default function DeleteAccount() {
  return (
    <Doc title="Delete your FamCircle account" lead="You can delete your account and everything in it at any time.">
      <h2>In the app (fastest)</h2>
      <ol>
        <li>Open FamCircle and tap your photo to open <b>You</b>.</li>
        <li>Tap <b>Delete account</b> at the bottom.</li>
        <li>Confirm. It happens straight away.</li>
      </ol>
      <p>The same option is on the website: sign in at <Link href="/">famcircle.in</Link>, open <b>You</b>, then <b>Delete account</b>.</p>

      <h2>Can&rsquo;t open the app?</h2>
      <p>Email <a href={`mailto:${CONTACT}?subject=Delete%20my%20FamCircle%20account`}>{CONTACT}</a> from anywhere with the subject &ldquo;Delete my account&rdquo; and the phone number you signed up with. We&rsquo;ll confirm it&rsquo;s you and delete it within 7 days.</p>

      <h2>What gets deleted</h2>
      <ul>
        <li>Your profile: phone number, name and photo.</li>
        <li>Your location and battery level.</li>
        <li>Everything you posted: messages, photos, voice notes, links, check-ins, SOS alerts, surprises, replies and reactions.</li>
        <li>Calendar plans you created, your notifications, devices and sign-ins.</li>
      </ul>
      <p>It&rsquo;s removed immediately. Copies in our database backups are overwritten within 30 days. Nothing is kept.</p>

      <h2>What stays</h2>
      <p>Circles you were in carry on for the other members. Places you added to a circle stay for them, owned by the circle&rsquo;s admin. If you were the last person in a circle, the circle is deleted too.</p>
    </Doc>
  );
}
