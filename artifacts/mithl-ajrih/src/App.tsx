import { useEffect, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ErrorBoundary } from '@/components/error-boundary';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import { Layout } from '@/components/layout';
import NotFound from '@/pages/not-found';
import Home from '@/pages/home';
import Start from '@/pages/start';
import Give from '@/pages/give';
import ThankYou from '@/pages/thank-you';
import CharityPage from '@/pages/charity';
import RestaurantPage from '@/pages/restaurant';
import AboutPage from '@/pages/about';
import SignIn from '@/pages/sign-in';
import SignUp from '@/pages/sign-up';
import Track from '@/pages/track';
import { useSession } from '@/lib/session';
import { Route, Switch, useLocation, useSearch, Router as WouterRouter } from 'wouter';

const queryClient = new QueryClient();

function Router() {
  const [location] = useLocation();
  const search = useSearch();
  const { account } = useSession();
  const accountId = account?.id ?? null;
  const accountRole = account?.role ?? null;
  useEffect(() => {
    if (window.location.hash === "#how-it-works") {
      document.getElementById("how-it-works")?.scrollIntoView({ behavior: "smooth" });
      return;
    }
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [location, search, accountId, accountRole]);

  return (
    <Layout>
      <RoutedErrorBoundary>
        <Switch>
          <Route path="/" component={Start} />
          <Route path="/give" component={Home} />
          <Route path="/give/:id" component={Give} />
          <Route path="/thank-you" component={ThankYou} />
          <Route path="/charity" component={CharityPage} />
          <Route path="/restaurant" component={RestaurantPage} />
          <Route path="/about" component={AboutPage} />
          <Route path="/sign-in" component={SignIn} />
          <Route path="/sign-up" component={SignUp} />
          <Route path="/track/:token" component={Track} />
          <Route component={NotFound} />
        </Switch>
      </RoutedErrorBoundary>
    </Layout>
  );
}

function RoutedErrorBoundary({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  return <ErrorBoundary resetKey={location}>{children}</ErrorBoundary>;
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}>
          <Router />
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
