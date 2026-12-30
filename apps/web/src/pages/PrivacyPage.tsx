import { StoryAnalyticsPreferences } from "@/components/StoryAnalyticsPreferences";
import { MarketingLayout } from "@/marketing/MarketingLayout";

export function PrivacyPage() {
  return (
    <MarketingLayout>
      <div className="pg">
        <header className="pg-head">
          <h1>Privacy Policy</h1>
          <p className="legal-date">Last updated: December 20, 2026</p>
        </header>

        <div className="legal">
          <section>
            <h2>
              1. Introduction
            </h2>
            <p>
              Welcome to Hot Metal, operated by Far Far Away Labs LTD, a company registered in Israel
              ("we," "us," or "our"). We are
              committed to protecting your privacy and ensuring you understand how we collect, use,
              and safeguard your information. This Privacy Policy applies to{" "}
              <a
                href="https://hotmetal.app"
              >
                hotmetal.app
              </a>{" "}
              and all related services.
            </p>
            <p>
              By using Hot Metal, you agree to the collection and use of information in accordance
              with this policy. If you do not agree with any part of this policy, please do not use
              our service.
            </p>
          </section>

          <section>
            <h2>
              2. Information We Collect
            </h2>

            <h3>
              2.1 Information You Provide
            </h3>
            <p>
              When you create an account or use Hot Metal, you may provide us with:
            </p>
            <ul>
              <li>Account information (name, email address, password)</li>
              <li>Profile information and preferences</li>
              <li>Content you create, draft, or publish through our platform</li>
              <li>Communications with us (support requests, feedback)</li>
              <li>Payment information (billing details are processed securely by Paddle — we do not store your full card details)</li>
            </ul>

            <h3>
              2.2 Sign-In Information
            </h3>
            <p>
              Hot Metal uses Clerk for authentication services. You can sign up with an email
              address and password, or with a third-party identity provider:
            </p>
            <ul>
              <li>
                <strong>Email and password:</strong> We receive the email address and name you enter.
                Clerk verifies your email address and stores your password; Hot Metal never receives
                or stores your password.
              </li>
              <li>
                <strong>Google Sign-In:</strong> When you sign in with Google, we receive your name,
                email address, and profile picture from your Google account. We do not have access to
                your Google password.
              </li>
              <li>
                <strong>Other OAuth Providers:</strong> If you use other sign-in methods (such as
                Microsoft, GitHub, or Apple), we receive similar basic profile information as permitted
                by that provider.
              </li>
            </ul>
            <p>
              This information is used solely to create and manage your Hot Metal account. Your use of
              third-party authentication is also subject to the privacy policies of those providers
              (Google, Microsoft, etc.).
            </p>

            <h3>
              2.3 Publishing and Social Connection Information
            </h3>
            <p>
              When you connect third-party accounts to Hot Metal for publishing purposes, we collect:
            </p>
            <ul>
              <li>
                <strong>LinkedIn:</strong> Profile information, connection data, and permissions to
                post content on your behalf when you authorize publishing
              </li>
              <li>
                <strong>X (formerly Twitter):</strong> Profile information, account handle, and
                permissions to post content on your behalf when you authorize publishing
              </li>
            </ul>
            <p>
              We only access the minimum information necessary to provide our services. You can
              disconnect these accounts at any time through your account settings.
            </p>

            <h3>
              2.4 Automatically Collected Information
            </h3>
            <p>
              We automatically collect certain information when you use our service:
            </p>
            <ul>
              <li>Usage data (features used, pages viewed, time spent)</li>
              <li>Device information (browser type, operating system, IP address)</li>
              <li>Log data (access times, error logs, referral URLs)</li>
              <li>Cookies and similar tracking technologies</li>
            </ul>
          </section>

          <section>
            <h2>
              3. How We Use Your Information
            </h2>
            <p>
              We use the information we collect to:
            </p>
            <ul>
              <li>Provide, maintain, and improve our services</li>
              <li>
                Process and publish content to your connected platforms (LinkedIn, X) when you
                authorize it
              </li>
              <li>Generate AI-assisted content drafts and suggestions</li>
              <li>Communicate with you about your account and service updates</li>
              <li>Respond to your support requests and feedback</li>
              <li>Monitor and analyze usage patterns to improve user experience</li>
              <li>Process subscription payments and manage billing through our payment processor, Paddle</li>
              <li>Detect, prevent, and address technical issues or fraudulent activity</li>
              <li>Comply with legal obligations</li>
            </ul>
          </section>

          <section>
            <h2>
              4. AI and Content Processing
            </h2>
            <p>
              Hot Metal uses artificial intelligence to help you create content. Here's how we handle
              your data:
            </p>
            <ul>
              <li>
                Your content (ideas, drafts, published posts) is processed by AI models to generate
                suggestions and variations
              </li>
              <li>
                We may use third-party AI providers (such as OpenAI, Anthropic, or others) to process
                your content
              </li>
              <li>
                We do not use your content to train third-party AI models unless you explicitly opt
                in
              </li>
              <li>
                If you use Talk (a live voice conversation with your writing partner), the audio
                from your microphone is sent to OpenAI, which transcribes it and answers in a
                spoken voice. We do not record or keep the audio ourselves; we keep a written
                transcript of the conversation in your story, alongside the rest of your chat
              </li>
              <li>You retain all rights to content you create on Hot Metal</li>
            </ul>
          </section>

          <section>
            <h2>
              5. Information Sharing and Disclosure
            </h2>
            <p>
              We do not sell your personal information. We may share your information in the
              following circumstances:
            </p>

            <h3>
              5.1 Third-Party Platforms
            </h3>
            <p>
              When you authorize us to publish content to LinkedIn, X, or other platforms, we share
              only the content and metadata necessary to complete the publishing action.
            </p>

            <h3>
              5.2 Service Providers
            </h3>
            <p>
              We work with trusted third-party service providers who help us operate our platform:
            </p>
            <ul>
              <li>Cloud infrastructure providers (Cloudflare)</li>
              <li>
                Authentication services (Clerk, which facilitates sign-in via Google, Microsoft, and
                other identity providers)
              </li>
              <li>
                Payment processing (Paddle — Paddle.com Market Limited handles all subscription
                billing and payment data on our behalf, subject to{" "}
                <a
                  href="https://www.paddle.com/legal/privacy"
                  target="_blank"
                  rel="noreferrer"
                >
                  Paddle's Privacy Policy
                </a>
                )
              </li>
              <li>AI and natural language processing services</li>
              <li>Analytics and monitoring services</li>
            </ul>
            <p>
              These providers are contractually obligated to protect your information and use it only
              for the services they provide to us. When you use third-party authentication (like Google
              Sign-In), you are also subject to that provider's terms of service and privacy policy.
            </p>

            <h3>
              5.3 Legal Requirements
            </h3>
            <p>
              We may disclose your information if required by law, legal process, or government
              request, or to protect the rights, property, or safety of Hot Metal, our users, or
              others.
            </p>

            <h3>
              5.4 Business Transfers
            </h3>
            <p>
              If Far Far Away Labs LTD is involved in a merger, acquisition, or sale of assets, your
              information may be transferred as part of that transaction. We will notify you of any
              such change and any choices you may have.
            </p>
          </section>

          <section>
            <h2>
              6. Data Security
            </h2>
            <p>
              We implement industry-standard security measures to protect your information:
            </p>
            <ul>
              <li>Data encryption in transit (TLS/SSL)</li>
              <li>Data encryption at rest</li>
              <li>Regular security audits and monitoring</li>
              <li>Access controls and authentication</li>
              <li>Secure infrastructure hosted on Cloudflare</li>
            </ul>
            <p>
              However, no method of transmission over the Internet or electronic storage is 100%
              secure. While we strive to protect your information, we cannot guarantee absolute
              security.
            </p>
          </section>

          <section>
            <h2>
              7. Data Retention
            </h2>
            <p>
              We retain your information for as long as your account is active or as needed to provide
              services. You can request deletion of your account and associated data at any time. We
              may retain certain information for legitimate business purposes or as required by law,
              such as:
            </p>
            <ul>
              <li>Backup copies (deleted within 90 days)</li>
              <li>Transaction records for accounting purposes</li>
              <li>Logs for security and fraud prevention</li>
            </ul>
          </section>

          <section>
            <h2>
              8. Your Privacy Rights
            </h2>
            <p>
              You have the following rights regarding your personal information:
            </p>
            <ul>
              <li>
                <strong>Access:</strong> Request a copy of your personal information
              </li>
              <li>
                <strong>Correction:</strong> Update or correct inaccurate information
              </li>
              <li>
                <strong>Deletion:</strong> Request deletion of your account and data
              </li>
              <li>
                <strong>Portability:</strong> Export your content in a standard format
              </li>
              <li>
                <strong>Opt-out:</strong> Unsubscribe from marketing communications
              </li>
              <li>
                <strong>Restriction:</strong> Limit how we process your information
              </li>
            </ul>
            <p>
              To exercise these rights, contact us at{" "}
              <a
                href="mailto:privacy@farfarawaylabs.com"
              >
                privacy@farfarawaylabs.com
              </a>
              . We will respond within 30 days.
            </p>
          </section>

          <section>
            <h2>
              9. International Data Transfers
            </h2>
            <p>
              Hot Metal is operated by Far Far Away Labs LTD, registered in Israel. Your information
              may be transferred to, stored, and processed in Israel or in other countries where our
              service providers (including Cloudflare, Clerk, and Paddle) operate. By using our
              service, you consent to this transfer. We ensure appropriate safeguards are in place
              to protect your information in accordance with this Privacy Policy and applicable data
              protection laws.
            </p>
            <p>
              Israel has been recognized by the European Commission as providing an adequate level of
              data protection. Where we transfer data to other countries, we rely on standard
              contractual clauses or other appropriate safeguards as required by applicable law.
            </p>
          </section>

          <section>
            <h2>
              10. Children's Privacy
            </h2>
            <p>
              Hot Metal is not intended for children under 13 years of age. We do not knowingly
              collect personal information from children under 13. If you believe we have collected
              information from a child under 13, please contact us immediately, and we will take steps
              to delete such information.
            </p>
          </section>

          <section>
            <h2>
              11. Cookies and Tracking Technologies
            </h2>
            <p>
              We use cookies and similar technologies to improve your experience:
            </p>
            <ul>
              <li>
                <strong>Essential cookies:</strong> Required for authentication and core functionality
              </li>
              <li>
                <strong>Analytics cookies:</strong> Help us understand how users interact with our
                service
              </li>
              <li>
                <strong>Preference cookies:</strong> Remember your settings and preferences
              </li>
            </ul>
            <p>
              You can control cookies through your browser settings. Note that disabling certain
              cookies may limit functionality.
            </p>
            <StoryAnalyticsPreferences />
          </section>

          <section>
            <h2>
              12. California Privacy Rights (CCPA)
            </h2>
            <p>
              If you are a California resident, you have additional rights under the California
              Consumer Privacy Act (CCPA):
            </p>
            <ul>
              <li>Right to know what personal information we collect and how we use it</li>
              <li>Right to request deletion of your personal information</li>
              <li>Right to opt-out of the sale of personal information (we do not sell your data)</li>
              <li>Right to non-discrimination for exercising your privacy rights</li>
            </ul>
            <p>
              To exercise these rights, contact us at{" "}
              <a
                href="mailto:privacy@farfarawaylabs.com"
              >
                privacy@farfarawaylabs.com
              </a>
              .
            </p>
          </section>

          <section>
            <h2>
              13. European Privacy Rights (GDPR)
            </h2>
            <p>
              If you are in the European Economic Area (EEA), you have rights under the General Data
              Protection Regulation (GDPR), including the rights listed in Section 8 above. Our lawful
              bases for processing your information include:
            </p>
            <ul>
              <li>Contract performance (providing our services)</li>
              <li>Consent (when you connect third-party accounts)</li>
              <li>Legitimate interests (improving our service, security)</li>
              <li>Legal obligations (compliance with applicable laws)</li>
            </ul>
          </section>

          <section>
            <h2>
              14. Changes to This Privacy Policy
            </h2>
            <p>
              We may update this Privacy Policy from time to time. We will notify you of any material
              changes by:
            </p>
            <ul>
              <li>Posting the new Privacy Policy on this page</li>
              <li>Updating the "Last updated" date</li>
              <li>Sending you an email notification (for significant changes)</li>
            </ul>
            <p>
              We encourage you to review this Privacy Policy periodically. Your continued use of Hot
              Metal after changes are posted constitutes your acceptance of the updated policy.
            </p>
          </section>

          <section>
            <h2>
              15. Contact Us
            </h2>
            <p>
              If you have questions, concerns, or requests regarding this Privacy Policy or our data
              practices, please contact us:
            </p>
            <div className="legal-card">
              <p className="legal-strong">
                Far Far Away Labs LTD
              </p>
              <p>
                Registered in Israel
              </p>
              <p>
                Privacy inquiries:{" "}
                <a
                  href="mailto:privacy@farfarawaylabs.com"
                >
                  privacy@farfarawaylabs.com
                </a>
              </p>
              <p>
                Website:{" "}
                <a
                  href="https://farfarawaylabs.com"
                  target="_blank"
                  rel="noreferrer"
                >
                  farfarawaylabs.com
                </a>
              </p>
            </div>
          </section>
        </div>
      </div>
    </MarketingLayout>
  );
}
