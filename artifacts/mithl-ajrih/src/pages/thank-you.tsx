import { useState } from "react";
import { Link, useLocation } from "wouter";
import { Share2, ArrowRight, Loader2, UtensilsCrossed } from "lucide-react";
import { demoSignIn } from "@workspace/api-client-react";
import { Crescent, Star } from "@/components/crescent";
import { GoldButton, GhostButton } from "@/components/layout";
import { appUrl, copyText, egp, errorMessage, loadReceipt, mealUnitLabel, peopleLabel } from "@/lib/app";
import { useSessionSwap } from "@/lib/session";
import { useToast } from "@/hooks/use-toast";
import { usePageMeta } from "@/hooks/use-page-meta";

export default function ThankYou() {
  usePageMeta("Jazak Allah khair", "Your iftar gift is confirmed. A partner restaurant will cook the meals and the charity will serve them before Maghrib.");
  const receipt = loadReceipt();
  const [, navigate] = useLocation();
  const swap = useSessionSwap();
  const { toast } = useToast();
  const [switching, setSwitching] = useState(false);

  if (!receipt) return (
    <div className="mx-auto max-w-lg px-5 py-20 text-center rise">
      <Crescent className="mx-auto h-14 w-14" strokeless />
      <h1 className="mt-6 text-xl font-semibold" data-testid="text-no-receipt">No recent gift to show here</h1>
      <p className="mt-2 text-sm text-muted-foreground">Receipts stay in this browser tab only. You can give an iftar from today's needs.</p>
      <Link href="/give" data-testid="link-give-from-empty" className="mt-8 inline-flex rounded-full bg-[#C9A227] px-6 py-3 text-sm font-semibold text-[#0F1B2D]">See today's needs</Link>
    </div>
  );

  const feeds = Math.max(1, receipt.feeds ?? 1);
  const peopleCount = receipt.meals * feeds;
  const people = peopleLabel(peopleCount);
  const mealName = receipt.mealName || "iftar meal";
  const dedicationRecipient = receipt.dedicationName?.trim()
    || (receipt.dedicationType === "my_parents" ? "your parents"
      : receipt.dedicationType === "someone_special" ? "someone special"
        : "your loved one");

  const continueAsRestaurant = async () => {
    if (switching) return;
    setSwitching(true);
    try {
      const account = await demoSignIn({ role: "restaurant", needId: receipt.needId });
      swap(account);
      navigate(`/restaurant?tab=orders&focus=${receipt.needId}`);
    } catch (e) {
      toast({ title: "Couldn't switch role", description: errorMessage(e), variant: "destructive" });
    } finally {
      setSwitching(false);
    }
  };

  const share = async () => {
    const msg = "I just gave iftar to " + people + " in Cairo with Mithl Ajrih. Give an iftar. Earn the same reward. " + appUrl();
    const ok = await copyText(msg);
    toast(ok ? { title: "Copied", description: "Message and link copied. Paste it anywhere to share." } : { title: "Couldn't copy", description: "Your browser blocked copying. Share this link: " + appUrl(), variant: "destructive" });
  };

  return (
    <div>
      <section className="night-sky relative overflow-hidden text-[#FAF6EE]">
        <Star className="twinkle absolute left-[14%] top-12 h-3 w-3 text-[#C9A227]" />
        <Star className="twinkle absolute right-[16%] top-24 h-2 w-2 text-[#FAF6EE]/70 [animation-delay:.8s]" />
        <Star className="twinkle absolute right-[30%] bottom-12 h-2.5 w-2.5 text-[#C9A227]/80 [animation-delay:1.6s]" />
        <div className="mx-auto max-w-xl px-5 py-16 sm:py-20 text-center">
          <Crescent className="glowin mx-auto h-28 w-28 sm:h-32 sm:w-32" />
          <h1 className="rise mt-8 text-4xl sm:text-5xl font-semibold tracking-tight" style={{ animationDelay: "300ms" }}>Jazak Allah khair</h1>
          <p className="rise mt-4 text-lg text-[#FAF6EE]/80" style={{ animationDelay: "420ms" }} data-testid="text-thank-meals">You just gave {receipt.meals} {mealUnitLabel(mealName, receipt.meals)} — about {people}.</p>
          <p className="rise mt-2 text-sm text-[#C9A227] tabular-nums" style={{ animationDelay: "500ms" }} data-testid="text-thank-amount">{egp(receipt.amount)} · {receipt.referenceCode} · demo payment</p>
          {receipt.completedIftar && (
            <div className="rise mx-auto mt-6 max-w-lg rounded-2xl border border-[#C9A227]/40 bg-[#FAF6EE]/10 p-5 text-left" data-testid="panel-iftar-complete">
              <p className="text-sm leading-relaxed text-[#FAF6EE]/90"><span className="font-amiri text-lg" dir="rtl" lang="ar">الحمد لله</span> — tonight&apos;s iftar is fully funded. Your gift completed an iftar for {receipt.completedPeople ?? peopleCount} fasting people. May Allah accept it from you 🤍</p>
            </div>
          )}
        </div>
      </section>

      <section className="mx-auto max-w-xl px-5 -mt-8 relative z-10 pb-16">
        {receipt.dedicationType && receipt.dedicationType !== "myself" && (
          <div className="mb-6 rounded-[26px] border border-[#C9A227]/35 bg-[#FBF5E4] p-5 text-center shadow-[var(--shadow)]" data-testid="panel-dedication-thanks">
            <p className="font-amiri text-2xl leading-relaxed text-[#6E5714]" dir="rtl" lang="ar">اللهم تقبّلها منّا ومنهم 🤍</p>
            <p className="mt-2 text-sm leading-relaxed">May Allah accept this iftar on behalf of {dedicationRecipient}.</p>
            {receipt.dedicationType === "deceased_loved_one" && (
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground" data-testid="text-continuing-charity">صدقة جارية — may it be a continuing charity for them.</p>
            )}
          </div>
        )}
        <div className="rise rounded-[26px] border border-[#C9A227]/40 bg-card p-6 sm:p-8 text-center shadow-[var(--shadow-md)]" style={{ animationDelay: "600ms" }}>
          <p dir="rtl" lang="ar" className="font-amiri text-2xl leading-[2.1]">«مَن فطَّر صائمًا كان له <span className="text-[#B08A17]">مثلُ أجرِه</span>، غيرَ أنَّه لا يَنقُصُ مِن أجرِ الصائمِ شيئًا»</p>
          <p dir="rtl" lang="ar" className="font-amiri mt-3 text-sm text-muted-foreground">رواه الترمذي وابن ماجه، وصححه ابن حبان</p>
          <p className="mt-4 text-sm font-medium">Give an iftar. Earn the same reward.</p>
        </div>

        {receipt.demoMode && (
          <div className="mt-6 rounded-[26px] border-2 border-[#B5533C]/45 bg-[#FFFDF8] p-5 sm:p-6 shadow-[var(--shadow)]" data-testid="panel-guided-restaurant">
            <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-[#B5533C]">
              <UtensilsCrossed className="h-3.5 w-3.5" /> Next step in the demo
            </p>
            <p className="mt-2 text-sm leading-relaxed text-foreground">
              Meals for <span className="font-semibold tabular-nums">{receipt.referenceCode}</span> are funded. Switch to {receipt.restaurantName} to start cooking and deliver with a photo.
            </p>
            <GoldButton
              type="button"
              onClick={continueAsRestaurant}
              disabled={switching}
              className="mt-4 w-full"
              data-testid="button-continue-restaurant"
            >
              {switching ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Continue as restaurant →
            </GoldButton>
          </div>
        )}

        <div className="mt-6 rounded-[26px] border border-[#C9A227]/25 bg-[#F3ECDD] p-6">
          <p className="text-xs uppercase tracking-[0.24em] font-semibold text-[#8A6C0E]">What happens next</p>
          <p className="mt-3 leading-relaxed" data-testid="text-next-steps">{receipt.restaurantName} will cook your meals. {receipt.charityName} will serve them before Maghrib.</p>
          {receipt.trackingToken ? (
            <Link href={"/track/" + receipt.trackingToken} data-testid="link-track-iftar" className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-[#8A6C0E] underline-offset-4 hover:underline">Track this iftar <ArrowRight className="h-4 w-4" /></Link>
          ) : (
            <p className="mt-4 text-sm text-muted-foreground" data-testid="text-track-unavailable">Live tracking isn't available for this gift, but the meals are on their way.</p>
          )}
        </div>

        <div className="mt-8 grid gap-3 sm:grid-cols-2">
          <GoldButton onClick={() => navigate("/give")} data-testid="button-give-another">Give another iftar</GoldButton>
          <GhostButton onClick={share} data-testid="button-share"><Share2 className="h-4 w-4" /> Share</GhostButton>
        </div>
      </section>
    </div>
  );
}
