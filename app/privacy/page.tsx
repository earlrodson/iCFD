export const metadata = {
  title: 'Privacy Policy',
}

export default function PrivacyPolicyPage() {
  return (
    <div className="min-h-screen bg-background">
      <div className="mx-auto max-w-2xl px-4 py-10">
        <h1 className="text-2xl font-bold text-foreground">Privacy Policy</h1>
        <p className="mt-2 text-sm text-muted-foreground">Last updated: October 9, 2026</p>

        <div className="mt-8 space-y-6 text-sm leading-7 text-foreground">
          <p>
            Catholic Faith Defender (&ldquo;iCFD&rdquo;, &ldquo;we&rdquo;, &ldquo;us&rdquo;) is an
            offline-first Catholic apologetics app. This policy explains what information we
            collect, why, and how it is handled when you use the app on the web, as an installed
            Progressive Web App, or through Google Play.
          </p>

          <section>
            <h2 className="text-lg font-semibold text-foreground">Information we collect</h2>
            <ul className="mt-3 list-disc space-y-2 pl-5">
              <li>
                <strong>Account information.</strong> If you create an account, we collect your
                email address and, if you sign in with Google or Apple, the name and email
                address those providers share with us. We use this to identify your account and
                sync your data across devices.
              </li>
              <li>
                <strong>Content you save.</strong> Favorites, notes, reading progress, and quiz
                results are linked to your account so they sync between devices.
              </li>
              <li>
                <strong>Certificates.</strong> If you complete a learning path, we generate a
                certificate that includes your name and a sequential serial number.
              </li>
              <li>
                <strong>Content you submit.</strong> If you contribute a topic for review (the
                &ldquo;Contribute a Topic&rdquo; feature), we store the text you submit and,
                where you are signed in, link it to your account.
              </li>
              <li>
                <strong>Usage analytics.</strong> We record which pages are viewed and how long
                they are viewed for, tied to an anonymous visitor identifier rather than your
                name or email, so we can understand which content is useful.
              </li>
              <li>
                <strong>Push notification data.</strong> If you enable notifications, your
                browser or device provides a push subscription endpoint and encryption keys,
                which we store solely to deliver notifications to that device.
              </li>
              <li>
                <strong>Device/app information (Google Play installs).</strong> Google Play may
                provide standard install and diagnostic information (e.g. app version, crash
                reports) under Google&rsquo;s own privacy terms; we do not separately collect
                device identifiers beyond what is described above.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-foreground">What we don&rsquo;t do</h2>
            <ul className="mt-3 list-disc space-y-2 pl-5">
              <li>We do not sell your personal information.</li>
              <li>We do not run third-party advertising or ad-tracking SDKs in the app.</li>
              <li>
                We do not share your account data with third parties except the service
                providers described below, who process it only on our behalf.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-foreground">How we use your information</h2>
            <ul className="mt-3 list-disc space-y-2 pl-5">
              <li>To create and secure your account, and let you sign in.</li>
              <li>To sync your favorites, notes, progress, and quiz history across devices.</li>
              <li>To issue and verify completion certificates.</li>
              <li>To review topic contributions before they are published.</li>
              <li>To send notifications you have opted into.</li>
              <li>To understand aggregate usage and improve the app&rsquo;s content and features.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-foreground">Where your data is stored</h2>
            <p className="mt-3">
              Account and content data is stored with Supabase, our database and authentication
              provider. Some content (favorites, reading progress) is also cached locally on your
              device so the app works offline, and syncs back to your account when you are signed
              in and online.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-foreground">Third-party sign-in</h2>
            <p className="mt-3">
              If you choose to sign in with Google or Apple, those providers handle your
              credentials directly; we only receive the profile information they share (typically
              name and email) to create your account. Review{' '}
              <a
                href="https://policies.google.com/privacy"
                className="text-primary underline"
                target="_blank"
                rel="noreferrer"
              >
                Google&rsquo;s
              </a>{' '}
              or{' '}
              <a
                href="https://www.apple.com/legal/privacy/"
                className="text-primary underline"
                target="_blank"
                rel="noreferrer"
              >
                Apple&rsquo;s
              </a>{' '}
              privacy policies for how they handle your data.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-foreground">Data retention</h2>
            <p className="mt-3">
              We retain your account and content data for as long as your account is active.
              Certificates and their serial numbers are kept indefinitely once issued, as they
              serve as a permanent record of completion. You may request deletion of your account
              and associated data at any time (see Contact below).
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-foreground">Your choices</h2>
            <ul className="mt-3 list-disc space-y-2 pl-5">
              <li>You can use most of the app without an account.</li>
              <li>You can disable push notifications at any time in your browser or device settings.</li>
              <li>
                You can request access to, correction of, or deletion of your personal data by
                contacting us at the email below.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-foreground">Children&rsquo;s privacy</h2>
            <p className="mt-3">
              iCFD is not directed at children under 13, and we do not knowingly collect personal
              information from children under 13.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-foreground">Changes to this policy</h2>
            <p className="mt-3">
              We may update this policy as the app changes. We will update the &ldquo;Last
              updated&rdquo; date above when we do.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-foreground">Contact us</h2>
            <p className="mt-3">
              Questions about this policy or your data can be sent to{' '}
              <a href="mailto:cfdnational1922@gmail.com" className="text-primary underline">
                cfdnational1922@gmail.com
              </a>
              .
            </p>
          </section>
        </div>
      </div>
    </div>
  )
}
