import type { Metadata } from "next";
import { CONTACT, Doc, UPDATED } from "@/components/Doc";

export const metadata: Metadata = { title: "Child safety standards · FamCircle", description: "FamCircle's standards against child sexual abuse and exploitation (CSAE)." };

export default function ChildSafety() {
  return (
    <Doc title="Child safety standards" lead={`FamCircle is built for families, and keeping children safe is at the heart of it. We have zero tolerance for child sexual abuse and exploitation (CSAE) and child sexual abuse material (CSAM). Last updated ${UPDATED}.`}>
      <h2>What is never allowed</h2>
      <p>Anyone using FamCircle must not create, share, request or link to:</p>
      <ul>
        <li>Child sexual abuse material (CSAM) of any kind, including drawn, edited or AI-generated imagery.</li>
        <li>Content that sexualises a minor, including suggestive comments, images or &ldquo;jokes&rdquo;.</li>
        <li>Grooming: building trust with a child, or their family, to sexually abuse or exploit them.</li>
        <li>Sextortion, or any threat or pressure involving intimate images of a minor.</li>
        <li>Trafficking, or any attempt to contact, meet or locate a child for sexual purposes.</li>
      </ul>
      <p>These rules are part of our <a href="/terms">Terms of use</a> and apply to every post, photo, voice note, link, reply, name and profile photo.</p>

      <h2>How FamCircle is designed to protect children</h2>
      <ul>
        <li><b>Private, invite-only circles.</b> There is no public feed, search or discovery: nobody can find or message a child they haven&rsquo;t been invited into a circle with.</li>
        <li><b>Families decide who is in.</b> People join only with an invite from the circle, and a circle&rsquo;s admins can remove anyone at any time.</li>
        <li><b>Location stays in the family.</b> A person&rsquo;s location is visible only to the circles they share with, and can be paused or turned off at any time.</li>
        <li><b>Children use FamCircle with a parent or guardian</b> who is in the same circle.</li>
      </ul>

      <h2>Reporting</h2>
      <p>Anyone can report a post from inside the app: tap the <b>•••</b> on the post and choose <b>Report post</b>. It disappears for the person who reported it, and the circle&rsquo;s admins are told at once. Admins can delete the post and remove the person from the circle.</p>
      <p>To report child sexual abuse or exploitation to us directly, including from outside the app, email <a href={`mailto:${CONTACT}?subject=Child%20safety%20report`}>{CONTACT}</a> with the subject &ldquo;Child safety report&rdquo;. Reports about child safety are handled first, ahead of everything else.</p>
      <p>If a child is in immediate danger, call the police on <b>112</b> (India) or your local emergency number first. In India you can also call <b>Childline 1098</b> or report online at <a href="https://cybercrime.gov.in">cybercrime.gov.in</a>.</p>

      <h2>What we do when we find or are told about CSAE</h2>
      <ol>
        <li>We remove the content and suspend the account involved, usually within 24 hours of a report.</li>
        <li>We preserve the information needed for an investigation, as the law requires.</li>
        <li>We report child sexual abuse material and exploitation to the authorities: in India to the National Cyber Crime Reporting Portal and the police, as required by the Protection of Children from Sexual Offences (POCSO) Act and the Information Technology Act and Rules, and to the National Center for Missing &amp; Exploited Children (NCMEC) where it applies.</li>
        <li>We cooperate fully with law enforcement.</li>
        <li>Accounts that break these standards are permanently banned.</li>
      </ol>

      <h2>Compliance</h2>
      <p>FamCircle complies with applicable child safety laws, including India&rsquo;s POCSO Act, 2012 and the Information Technology Act, 2000 and its rules, and with the child safety policies of the Google Play Store and the Apple App Store.</p>

      <h2>Child safety contact</h2>
      <p>Our designated contact for child safety, for users, authorities and app stores: <a href={`mailto:${CONTACT}`}>{CONTACT}</a>.</p>
    </Doc>
  );
}
