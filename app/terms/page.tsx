import type { Metadata } from "next";
import { CONTACT, Doc, UPDATED } from "@/components/Doc";

export const metadata: Metadata = { title: "Terms · FamCircle", description: "The terms for using FamCircle." };

export default function Terms() {
  return (
    <Doc title="Terms of use" lead={`By using FamCircle you agree to these terms. Last updated ${UPDATED}.`}>
      <h2>Using FamCircle</h2>
      <p>FamCircle is for sharing location and moments with your own family and close people. Only invite people who want to be in your circle, and only share someone&rsquo;s location or photos with their agreement. Children should use FamCircle with a parent or guardian.</p>

      <h2>What you can&rsquo;t do</h2>
      <ul>
        <li>Track anyone without their knowledge or consent.</li>
        <li>Post anything illegal, hateful, harassing, sexual involving minors, or that violates someone else&rsquo;s rights.</li>
        <li>Try to access circles or accounts that aren&rsquo;t yours, or disrupt the service.</li>
      </ul>
      <p>There is no tolerance for objectionable content or abusive behaviour, and none at all for child sexual abuse or exploitation: see our <a href="/child-safety">child safety standards</a>. Anyone can report a post from its menu; a circle&rsquo;s admins can remove posts and remove members. We review reports and remove content and accounts that break these terms, usually within 24 hours.</p>

      <h2>Your content</h2>
      <p>What you post stays yours. You give us permission to store it and show it to the people you shared it with, only to run FamCircle.</p>

      <h2>Safety features</h2>
      <p>Location, arrival alerts and SOS depend on your phone, its settings, battery and network, so they can be late or fail. FamCircle is not an emergency service: in an emergency, call your local emergency number (112 in India) first.</p>

      <h2>Ending</h2>
      <p>You can stop using FamCircle and delete your account at any time. We may suspend accounts that break these terms.</p>

      <h2>The legal part</h2>
      <p>FamCircle is provided &ldquo;as is&rdquo;. To the extent the law allows, we aren&rsquo;t liable for indirect losses or for anything caused by delayed or missing location or alerts. These terms are governed by the laws of India.</p>

      <h2>Contact</h2>
      <p><a href={`mailto:${CONTACT}`}>{CONTACT}</a></p>
    </Doc>
  );
}
