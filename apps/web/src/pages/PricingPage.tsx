import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { useUser } from "@clerk/react";
import { toast } from "sonner";
import { MarketingLayout } from "@/marketing/MarketingLayout";
import { Check, FaqMark } from "@/marketing/icons";
import { usePaddle } from "@/hooks/usePaddle";
import { PADDLE_PRICE_IDS } from "@/lib/paddle-config";

/* ------------------------------------------------------------------ */
/*  Feature lists                                                      */
/* ------------------------------------------------------------------ */

const CREATOR_FEATURES = [
  "2 blogs",
  "3 topics per blog",
  "3 stories published a week, per blog",
  "Ready-made voices",
  "Unlimited writing with your AI partner",
  "Share to LinkedIn and X",
  "AI images (40 a day)",
  "All templates",
  "RSS and Atom feeds",
  "Reader comments",
];

const GROWTH_FEATURES = [
  "5 blogs",
  "Unlimited topics",
  "10 stories published a week, per blog",
  "Autopilot up to several times a day",
  "Up to 5 voices learned from your writing",
  "AI images (120 a day)",
  "Priority support",
];

interface EnterpriseFeature {
  label: string;
  planned?: boolean;
}

const ENTERPRISE_FEATURES: EnterpriseFeature[] = [
  { label: "Unlimited blogs" },
  { label: "Unlimited stories a week" },
  { label: "Unlimited voices" },
  { label: "Team collaboration", planned: true },
  { label: "Custom templates", planned: true },
  { label: "SSO", planned: true },
  { label: "Dedicated support & SLA" },
];

/* ------------------------------------------------------------------ */
/*  Price preview hook                                                 */
/* ------------------------------------------------------------------ */

interface LocalizedPrice {
  monthly: string | null;
  yearly: string | null;
  yearlyPerMonth: string | null;
  savingsPercent: number;
}

function usePricePreview() {
  const [prices, setPrices] = useState<LocalizedPrice>({
    monthly: null,
    yearly: null,
    yearlyPerMonth: null,
    savingsPercent: 0,
  });

  useEffect(() => {
    async function fetchPrices() {
      try {
        // Dynamic import to access Paddle's price preview without the full SDK init
        const { initializePaddle } = await import("@paddle/paddle-js");
        const token = import.meta.env.VITE_PADDLE_CLIENT_TOKEN;
        if (!token) return;

        const environment =
          import.meta.env.VITE_PADDLE_ENVIRONMENT === "production"
            ? "production"
            : "sandbox";

        const paddle = await initializePaddle({ token, environment });
        if (!paddle) return;

        const preview = await paddle.PricePreview({
          items: [
            { priceId: PADDLE_PRICE_IDS.growthMonthly, quantity: 1 },
            { priceId: PADDLE_PRICE_IDS.growthYearly, quantity: 1 },
          ],
        });

        const monthlyLine = preview.data.details.lineItems.find(
          (item) => item.price.id === PADDLE_PRICE_IDS.growthMonthly,
        );
        const yearlyLine = preview.data.details.lineItems.find(
          (item) => item.price.id === PADDLE_PRICE_IDS.growthYearly,
        );

        if (monthlyLine && yearlyLine) {
          const monthlyAmount = Number(
            monthlyLine.formattedTotals.subtotal.replace(/[^\d.]/g, ""),
          );
          const yearlyAmount = Number(
            yearlyLine.formattedTotals.subtotal.replace(/[^\d.]/g, ""),
          );
          const yearlyPerMonth = yearlyAmount / 12;

          // Extract currency symbol from formatted price
          const currencyMatch =
            monthlyLine.formattedTotals.subtotal.match(/^[^\d]+/);
          const currencySymbol = currencyMatch ? currencyMatch[0] : "$";

          const savings = Math.round(
            (1 - yearlyPerMonth / monthlyAmount) * 100,
          );

          setPrices({
            monthly: monthlyLine.formattedTotals.subtotal,
            yearly: yearlyLine.formattedTotals.subtotal,
            yearlyPerMonth: `${currencySymbol}${yearlyPerMonth.toFixed(2)}`,
            savingsPercent: savings,
          });
        }
      } catch {
        // Silently fail — fallback prices will be shown
      }
    }

    fetchPrices();
  }, []);

  return prices;
}

/* ------------------------------------------------------------------ */
/*  Page component                                                     */
/* ------------------------------------------------------------------ */

/**
 * Static content for pre-rendering (no Clerk/Paddle hooks).
 * The real PricingPage below hydrates on the client with full interactivity.
 */
export function PricingContent() {
  return (
    <MarketingLayout>
      <div className="pg">
        <PricingHeader />
      </div>
    </MarketingLayout>
  );
}

function PricingHeader({ children }: { children?: React.ReactNode }) {
  return (
    <header className="pg-head">
      <h1>Simple, transparent pricing</h1>
      <p className="sub">
        Start free and upgrade when you&apos;re ready. No surprise fees, no
        credit card required to get started.
      </p>
      {children}
    </header>
  );
}

export function PricingPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, isSignedIn } = useUser();
  const [billingPeriod, setBillingPeriod] = useState<"monthly" | "yearly">(
    "monthly",
  );
  const prices = usePricePreview();
  const autoCheckoutDone = useRef(false);

  const { ready: paddleReady, openCheckout } = usePaddle({
    onCheckoutCompleted: () => {
      toast.success("Welcome to Growth! Your account is being upgraded.");
      navigate("/dashboard");
    },
  });

  // Auto-open checkout after sign-up redirect (e.g. /pricing?checkout=monthly)
  useEffect(() => {
    if (autoCheckoutDone.current) return;
    if (!isSignedIn || !user?.id || !paddleReady) return;

    const checkoutBilling = searchParams.get("checkout");
    if (!checkoutBilling) return;

    autoCheckoutDone.current = true;
    setSearchParams({}, { replace: true });

    const priceId =
      checkoutBilling === "yearly"
        ? PADDLE_PRICE_IDS.growthYearly
        : PADDLE_PRICE_IDS.growthMonthly;

    openCheckout(priceId, user.primaryEmailAddress?.emailAddress, user.id);
  }, [
    isSignedIn,
    user,
    paddleReady,
    searchParams,
    setSearchParams,
    openCheckout,
  ]);

  const handleStartGrowth = useCallback(() => {
    if (!isSignedIn) {
      // Redirect to sign-up, then back here with checkout param
      navigate(
        `/sign-up?redirect_url=${encodeURIComponent(`/pricing?checkout=${billingPeriod}`)}`,
      );
      return;
    }

    const priceId =
      billingPeriod === "monthly"
        ? PADDLE_PRICE_IDS.growthMonthly
        : PADDLE_PRICE_IDS.growthYearly;

    openCheckout(priceId, user?.primaryEmailAddress?.emailAddress, user?.id);
  }, [billingPeriod, isSignedIn, user, openCheckout, navigate]);

  const displayPrice =
    billingPeriod === "monthly" ? prices.monthly : prices.yearlyPerMonth;

  return (
    <MarketingLayout>
      <div className="pg">
        <PricingHeader>
          {/* Billing toggle */}
          <div className="billing">
            <span className={billingPeriod === "monthly" ? "on" : undefined}>
              Monthly
            </span>
            <button
              type="button"
              role="switch"
              className="sw"
              aria-checked={billingPeriod === "yearly"}
              aria-label="Toggle annual billing"
              onClick={() =>
                setBillingPeriod((prev) =>
                  prev === "monthly" ? "yearly" : "monthly",
                )
              }
            />
            <span className={billingPeriod === "yearly" ? "on" : undefined}>
              Yearly
            </span>
            {prices.savingsPercent > 0 && (
              <span className="save">Save {prices.savingsPercent}%</span>
            )}
          </div>
        </PricingHeader>

        {/* Pricing cards */}
        <div className="wrap">
          <div className="plans three">
            {/* Creator — Free */}
            <PricingCard
              name="Creator"
              badge="Free forever"
              price="$0"
              priceSuffix="/ month"
              description="Everything you need to start building your content engine."
              features={CREATOR_FEATURES.map((f) => ({ label: f }))}
              cta={
                <Link to="/sign-up" className="btn btn-s">
                  Start writing free
                </Link>
              }
            />

            {/* Growth — Paid, highlighted */}
            <PricingCard
              name="Growth"
              badge="Most Popular"
              price={displayPrice}
              priceSuffix={
                billingPeriod === "monthly" ? "/ month" : "/ month, billed yearly"
              }
              priceLoading={!displayPrice}
              description="For creators serious about growing their audience consistently."
              highlighted
              includedFrom="Everything in Creator, plus:"
              features={GROWTH_FEATURES.map((f) => ({ label: f }))}
              cta={
                <button
                  type="button"
                  onClick={handleStartGrowth}
                  className="btn btn-p"
                >
                  Start Growth Plan
                </button>
              }
            />

            {/* Enterprise — Custom */}
            <PricingCard
              name="Enterprise"
              badge="For teams"
              price="Custom"
              description="Tailored for teams and organizations with advanced needs."
              includedFrom="Everything in Growth, plus:"
              features={ENTERPRISE_FEATURES}
              cta={
                <a
                  href="mailto:hello@hotmetalapp.com?subject=Enterprise%20Plan%20Inquiry"
                  className="btn btn-s"
                >
                  Contact Us
                </a>
              }
            />
          </div>
        </div>

        <div className="pg-body pg-narrow">
          {/* FAQ */}
          <section className="pg-sec">
            <h2>Billing FAQ</h2>
            <p className="pg-p">
              Answers to the most common billing and plan questions.
            </p>

            <div className="qa">
              <FaqItem
                question="Can I try before I pay?"
                answer="Yes! The Creator tier is completely free forever. You get full access to writing with your AI partner, publishing to your blog, sharing to LinkedIn and X, and more. No credit card required to sign up."
              />
              <FaqItem
                question="How does billing work?"
                answer="Paddle handles all billing, invoicing, and tax compliance. When you upgrade to Growth, you'll be charged monthly or yearly depending on your selection. Paddle supports credit cards, PayPal, and other local payment methods depending on your region."
              />
              <FaqItem
                question="Can I upgrade or downgrade?"
                answer="Yes. You can upgrade from Creator to Growth at any time, and changes take effect immediately. If you downgrade, you'll keep your current plan features until the end of your billing period."
              />
              <FaqItem
                question="What happens when I cancel?"
                answer="If you cancel your Growth subscription, your access continues until the end of the current billing period. After that, your account reverts to the Creator tier. Your content is never deleted."
              />
              <FaqItem
                question="What payment methods do you accept?"
                answer="Through Paddle, we accept all major credit and debit cards (Visa, Mastercard, American Express), PayPal, Apple Pay, Google Pay, and various local payment methods depending on your country."
              />
            </div>
          </section>

          {/* Bottom CTA */}
          <section className="pg-cta">
            <h2 className="pg-h2">Ready to grow your audience?</h2>
            <p className="pg-p">
              Start free, publish consistently, and upgrade when you need more
              power.
            </p>
            <div className="cta-row">
              <Link to="/sign-up" className="btn btn-p lg">
                Start writing free
              </Link>
              <Link to="/" className="link">
                Learn more
              </Link>
            </div>
          </section>
        </div>
      </div>
    </MarketingLayout>
  );
}

/* ------------------------------------------------------------------ */
/*  Pricing card component                                             */
/* ------------------------------------------------------------------ */

interface PricingFeature {
  label: string;
  planned?: boolean;
}

interface PricingCardProps {
  name: string;
  badge: string;
  price: string | null;
  priceSuffix?: string;
  priceLoading?: boolean;
  description: string;
  highlighted?: boolean;
  includedFrom?: string;
  features: PricingFeature[];
  cta: React.ReactNode;
}

function PricingCard({
  name,
  badge,
  price,
  priceSuffix,
  priceLoading,
  description,
  highlighted,
  includedFrom,
  features,
  cta,
}: PricingCardProps) {
  return (
    <article className={highlighted ? "plan hi" : "plan"}>
      {/* The badge sits beside the plan name, never above it */}
      <div className="plan-name">
        <h3>{name}</h3>
        <span className="plan-badge">{badge}</span>
      </div>

      <p className="price">
        {priceLoading ? (
          <span className="price-skel" role="img" aria-label="Loading price" />
        ) : (
          <>
            {price}
            {priceSuffix && <small>{priceSuffix}</small>}
          </>
        )}
      </p>

      <p className="plan-desc">{description}</p>

      <div className="plan-cta">{cta}</div>

      {includedFrom && <p className="plan-from">{includedFrom}</p>}
      <ul>
        {features.map((feature) => (
          <li key={feature.label}>
            <Check />
            <span>
              {feature.label}
              {feature.planned && <span className="planned"> (planned)</span>}
            </span>
          </li>
        ))}
      </ul>
    </article>
  );
}

/* ------------------------------------------------------------------ */
/*  FAQ item                                                           */
/* ------------------------------------------------------------------ */

function FaqItem({ question, answer }: { question: string; answer: string }) {
  return (
    <details>
      <summary>
        {question}
        <FaqMark />
      </summary>
      <p>{answer}</p>
    </details>
  );
}
