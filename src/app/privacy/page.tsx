import type { Metadata } from "next";
import Link from "next/link";

/**
 * What DockIn does with a student's data, in words a student can check.
 *
 * Written plainly rather than defensively: every claim here is one you could go
 * and verify in the code. It is also the page Google Play requires before an
 * app that connects to Camu and the LMS can be listed on the Play Store.
 */

export const metadata: Metadata = {
  title: "Privacy — DockIn",
  description: "What DockIn stores, what it never sees, and how to get rid of it.",
};

export default function Privacy() {
  return (
    <main className="page-wash min-h-dvh px-5 pt-10 pb-16">
      <article className="mx-auto w-full max-w-md">
        <h1 className="text-[30px] font-semibold leading-tight tracking-tight">Privacy</h1>
        <p className="mt-2 text-[13px] text-muted">Last updated 30 December 2026</p>

        <p className="mt-5 text-[15px]">
          DockIn is made by a student for students. It keeps as little as it can, and everything it
          keeps is yours.
        </p>

        <Section title="What is stored">
          <p>
            Your attendance, timetable, tasks and the things you share live on your own
            phone. If you sign in, a copy is kept in your own account so a new phone can get it
            back. Nobody else can read it: the database only ever returns your own rows, and what
            friends see is limited to what you choose to share with them.
          </p>
        </Section>

        <Section title="What friends can see">
          <p>
            Your name, your picture, and whatever you post to a group or send them. If you turn on
            attendance sharing, they see one word — Safe, Cutting it close, or Below target — and
            never the percentage. People find you only by your eight-character code. There is no way
            to search for someone by name, email or phone number.
          </p>
        </Section>

        <Section title="The campus map, if you turn it on">
          <p>
            On the website, on iPhone, and in DockIn&rsquo;s newer Android version, you can show your friends where you are
            on campus. It is off until you switch it on, and only accepted friends can see it.
          </p>
          <ul className="mt-2 list-disc space-y-1.5 pl-5">
            <li>
              What is saved is the name of a place, like Library. It stops showing after two hours, or
              after nine for a hostel. A hostel is only ever saved as &ldquo;in hostel&rdquo;, never which one.
            </li>
            <li>
              While the map is on, friends you share your timetable with also see the block your class is
              in at that time.
            </li>
            <li>
              Live location is a second switch. It works only while the map is open on your screen, and
              your friends see your spot on the campus map. Your phone works that spot out itself, so your
              GPS position is never sent. Outside the campus nothing is shared at all.
            </li>
            <li>Tap Hide me and everything about you on the map is deleted.</li>
          </ul>
        </Section>

        <Section title="Chats, photos and voice messages">
          <ul className="list-disc space-y-1.5 pl-5">
            <li>
              What you send in a chat is kept on DockIn&rsquo;s server and can be opened only by the people
              in that chat. It is not end-to-end encrypted.
            </li>
            <li>
              A photo is made smaller on your phone first, and where it was taken is removed from it.
              The microphone is on only while you record a voice message.
            </li>
            <li>Delete for everyone removes the photo or recording from the server too.</li>
          </ul>
        </Section>

        <Section title="Snaps and stories">
          <ul className="list-disc space-y-1.5 pl-5">
            <li>
              A snap is locked on your phone before it is uploaded. The person you send it to can open it
              once. If they never do, it can no longer be opened after 24 hours.
            </li>
            <li>A story can be seen by all your friends for 24 hours, and you can see who watched it.</li>
            <li>
              The photo is deleted from DockIn&rsquo;s storage some time after that. Until then the server
              holds its key: private from other people, but not end-to-end encrypted.
            </li>
            <li>
              Lenses find your face on the phone itself. No picture of your face is sent anywhere for that.
            </li>
            <li>
              On an iPhone or in a browser, DockIn cannot stop someone from taking a screenshot of your
              snap. Send only what you would be fine with them keeping.
            </li>
          </ul>
        </Section>

        <Section title="Camu and the LMS, if you connect them">
          <p>
            The Android app can read your own attendance and timetable from Camu, and your pending
            assignments from the LMS, so you never type them in. It only reads; it never marks,
            submits or changes anything there.
          </p>
          <ul className="mt-2 list-disc space-y-1.5 pl-5">
            <li>
              Camu: you sign in on Camu&rsquo;s own page with Microsoft, inside the app. DockIn never
              sees that password. It keeps the sign-in Camu gives back, encrypted on your phone.
            </li>
            <li>
              LMS: your LMS username and password are kept encrypted on your phone with Android&rsquo;s
              keystore, so the app can sign in again when the LMS logs you out. They are sent to the
              LMS and nowhere else.
            </li>
            <li>
              On the website and iPhone, Camu&rsquo;s own page cannot open inside DockIn. There you type
              your Camu email and password into DockIn, and DockIn&rsquo;s server signs in to Camu for you.
              It keeps that password encrypted so it can sign in again, uses it for nothing else, and
              deletes it when you disconnect. The LMS login works the same way there.
            </li>
            <li>
              Android: if you add the parents&rsquo; approval login, it is kept encrypted on your phone only.
              DockIn uses it to approve your passes, and to sign in to Camu again when Camu signs you out.
              It stays through logging out, and is wiped if someone else signs in on that phone.
            </li>
            <li>
              Your Camu attendance and timetable stay on your phone. Assignments found on the LMS
              become tasks, and are backed up like any task you add yourself. It checks about once an
              hour, and only Camu and the LMS are contacted.
            </li>
            <li>Disconnect either one in Profile and everything it kept for it is wiped at once.</li>
          </ul>
        </Section>

        <Section title="What the DockIn team sees">
          <p>
            To keep DockIn working, the team can see for each account: when it last opened DockIn
            and on which days, the app version and whether it&rsquo;s the Android app or the
            website, and whether Camu, the LMS and notifications are set up. If the app crashes, the
            error message is sent too. That&rsquo;s all — never your attendance, timetable, tasks,
            chats or files.
          </p>
          <p className="mt-2">
            If someone reports a message you sent, that one message is shown to the team with the
            report. Accounts that break the rules can be suspended, and you&rsquo;ll see why.
          </p>
        </Section>

        <Section title="What is never collected">
          <p>
            No advertising, no ad tracking, no location unless you switch it on for the map, no contacts, no selling anything to anyone,
            and nothing about what you look at or type in the app beyond what is listed above.
          </p>
        </Section>

        <Section title="Getting rid of it">
          <p>
            Log out and the copy on that phone goes. To have your account and everything in it
            deleted, write to{" "}
            <a href="mailto:motionsachin1@gmail.com" className="font-medium text-accent">
              motionsachin1@gmail.com
            </a>{" "}
            and it will be done.
          </p>
        </Section>

        <Section title="Who to ask">
          <p>
            DockIn is built by Sachin Kumar, a student at Bennett University. Questions, or anything
            that looks wrong, go to{" "}
            <a href="mailto:motionsachin1@gmail.com" className="font-medium text-accent">
              motionsachin1@gmail.com
            </a>
            .
          </p>
        </Section>

        <p className="mt-10 text-center text-[13px] text-muted">
          <Link href="/" className="font-medium text-accent">
            Open DockIn
          </Link>
        </p>
      </article>
    </main>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="lift mt-5 rounded-3xl bg-surface p-5">
      <h2 className="text-[16px] font-semibold">{title}</h2>
      <div className="mt-2 space-y-2 text-[14px] leading-relaxed text-muted">{children}</div>
    </section>
  );
}
