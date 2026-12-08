import type { Metadata } from "next";
import { CONTACT, Doc } from "@/components/Doc";

export const metadata: Metadata = { title: "Help · FamCircle", description: "Help with FamCircle, and how to reach us." };

export default function Support() {
  return (
    <Doc title="Help" lead="Answers to the common questions. Anything else, write to us and a person will reply, usually within a day.">
      <h2>Contact us</h2>
      <p><a href={`mailto:${CONTACT}`}>{CONTACT}</a></p>

      <h2>My family can&rsquo;t see where I am</h2>
      <ul>
        <li>Check that location sharing is on for that circle (Circle tab).</li>
        <li>Allow location <b>Always</b> (iPhone: Settings → FamCircle → Location; Android: Settings → Apps → FamCircle → Permissions → Location → Allow all the time).</li>
        <li>On Android, turn off battery optimisation for FamCircle so the phone doesn&rsquo;t stop it in the background.</li>
      </ul>

      <h2>I&rsquo;m not getting notifications</h2>
      <p>Allow notifications for FamCircle in your phone&rsquo;s settings. On iPhone, also check that Focus or Do Not Disturb isn&rsquo;t holding them back.</p>

      <h2>How do I add someone?</h2>
      <p>Open the Circle tab and share the invite link or QR code. They join with their own phone number.</p>

      <h2>Pausing or stopping location</h2>
      <p>Pause sharing for a while from your profile, or turn it off per circle from the Circle tab. Leaving a circle stops all sharing with it.</p>

      <h2>Reporting a post or removing someone</h2>
      <p>Tap the ••• on any post and choose <b>Report</b>: it disappears for you and the circle&rsquo;s admins are told. Admins can delete any post and remove members from the Circle tab.</p>

      <h2>Deleting a circle</h2>
      <p>A circle&rsquo;s admin can delete it for everyone from the Circle tab: <b>Delete circle</b>. Its Space, places, plans and invite links are deleted; everyone keeps their account and other circles. To just step out yourself, use <b>Leave circle</b>.</p>

      <h2>Deleting your account</h2>
      <p>In the app: <b>You → Delete account</b>. See <a href="/delete-account">account deletion</a>.</p>
    </Doc>
  );
}
