'use client';
import '@/index.css';
import { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import AppLayout from '@/app/components/AppLayout';
import RequireAdmin from '@/app/components/RequireAdmin';
import { CartProvider } from '@/app/lib/CartContext';
import RouteFallback from '@/app/components/RouteFallback';
import PushRegistration from '@/app/components/PushRegistration';
import { useEffect, useRef } from 'react';
import { App as NativeApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';

function NativeLifecycle() {
  const navigate = useNavigate();
  const lastBackAt = useRef(0);
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    void StatusBar.setOverlaysWebView({ overlay: false });
    void StatusBar.setStyle({ style: Style.Dark });
    const listener = NativeApp.addListener('backButton', ({ canGoBack }) => {
      const dialog = document.querySelector('[role="dialog"], [role="alertdialog"]');
      if (dialog) {
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        return;
      }
      if (canGoBack || window.location.pathname !== '/') {
        navigate(-1);
        return;
      }
      const now = Date.now();
      if (now - lastBackAt.current < 2000) void NativeApp.exitApp();
      else {
        lastBackAt.current = now;
        toast.info('Press back again to exit Arena League.');
      }
    });
    return () => { void listener.then(handle => handle.remove()); };
  }, [navigate]);
  return null;
}

const Home = lazy(() => import('@/app/pages/Home'));
const Games = lazy(() => import('@/app/pages/Games'));
const GameModes = lazy(() => import('@/app/pages/GameModes'));
const Tournaments = lazy(() => import('@/app/pages/Tournaments'));
const TournamentDetail = lazy(() => import('@/app/pages/TournamentDetail'));
const Leaderboard = lazy(() => import('@/app/pages/Leaderboard'));
const Community = lazy(() => import('@/app/pages/Community'));
const Partners = lazy(() => import('@/app/pages/Partners'));
const SocialMedia = lazy(() => import('@/app/pages/SocialMedia'));
const Giveaways = lazy(() => import('@/app/pages/Giveaways'));
const WalletPage = lazy(() => import('@/app/pages/Wallet'));
const Notifications = lazy(() => import('@/app/pages/Notifications'));
const Support = lazy(() => import('@/app/pages/Support'));
const Profile = lazy(() => import('@/app/pages/Profile'));
const ArenaPass = lazy(() => import('@/app/pages/ArenaPass'));
const ReferralLeaderboard = lazy(() => import('@/app/pages/ReferralLeaderboard'));
const Affiliate = lazy(() => import('@/app/pages/Affiliate'));
const AdminEconomy = lazy(() => import('@/app/pages/admin/AdminEconomy'));
const AdminAffiliate = lazy(() => import('@/app/pages/admin/AdminAffiliate'));
const NotFound = lazy(() => import('@/app/pages/NotFound'));
const LandingPage = lazy(() => import('@/app/landing/LandingPage'));
const LandingAdminPage = lazy(() => import('@/app/landing/LandingAdminPage'));

const PartnerProgramApply = lazy(() => import('@/app/pages/partner-program/PartnerProgramApply'));
const PartnerProgramVideos = lazy(() => import('@/app/pages/partner-program/PartnerProgramVideos'));
const PartnerProgramVideoDetail = lazy(() => import('@/app/pages/partner-program/PartnerProgramVideoDetail'));
const CreatorsFeed = lazy(() => import('@/app/pages/partner-program/CreatorsFeed'));

const ShopCoupons = lazy(() => import('@/app/pages/shop/ShopCoupons'));
const CouponCheckout = lazy(() => import('@/app/pages/shop/CouponCheckout'));
const MyCoupons = lazy(() => import('@/app/pages/shop/MyCoupons'));
const ShopStore = lazy(() => import('@/app/pages/shop/ShopStore'));
const ProductDetail = lazy(() => import('@/app/pages/shop/ProductDetail'));
const Cart = lazy(() => import('@/app/pages/shop/Cart'));
const Checkout = lazy(() => import('@/app/pages/shop/Checkout'));
const StoreOrders = lazy(() => import('@/app/pages/shop/StoreOrders'));
const Wishlist = lazy(() => import('@/app/pages/shop/Wishlist'));

const AdminDashboard = lazy(() => import('@/app/pages/admin/AdminDashboard'));
const AdminStaff = lazy(() => import('@/app/pages/admin/AdminStaff'));
const AdminGames = lazy(() => import('@/app/pages/admin/AdminGames'));
const AdminGameModes = lazy(() => import('@/app/pages/admin/AdminGameModes'));
const AdminTournaments = lazy(() => import('@/app/pages/admin/AdminTournaments'));
const AdminTournamentSchedulesPage = lazy(() => import('@/app/pages/admin/AdminTournamentSchedulesPage'));
const AdminBracket = lazy(() => import('@/app/pages/admin/AdminBracket'));
const AdminUsers = lazy(() => import('@/app/pages/admin/AdminUsers'));
const AdminWallet = lazy(() => import('@/app/pages/admin/AdminWallet'));
const AdminPaymentSettings = lazy(() => import('@/app/pages/admin/AdminPaymentSettings'));
const AdminCommunity = lazy(() => import('@/app/pages/admin/AdminCommunity'));
const AdminPartners = lazy(() => import('@/app/pages/admin/AdminPartners'));
const AdminSocialMedia = lazy(() => import('@/app/pages/admin/AdminSocialMedia'));
const AdminGiveaways = lazy(() => import('@/app/pages/admin/AdminGiveaways'));
const AdminContent = lazy(() => import('@/app/pages/admin/AdminContent'));
const AdminAppUpdates = lazy(() => import('@/app/pages/admin/AdminAppUpdates'));
const AdminPartnerProgram = lazy(() => import('@/app/pages/admin/AdminPartnerProgram'));
const AdminPartnerProgramTerms = lazy(() => import('@/app/pages/admin/AdminPartnerProgramTerms'));
const AdminPlatformTerms = lazy(() => import('@/app/pages/admin/AdminPlatformTerms'));
const AdminSupport = lazy(() => import('@/app/pages/admin/AdminSupport'));
const AdminArenaPass = lazy(() => import('@/app/pages/admin/AdminArenaPass'));
const AdminCouponBrands = lazy(() => import('@/app/pages/admin/shop/AdminCouponBrands'));
const AdminCouponOrders = lazy(() => import('@/app/pages/admin/shop/AdminCouponOrders'));
const AdminStoreCategories = lazy(() => import('@/app/pages/admin/shop/AdminStoreCategories'));
const AdminStoreProducts = lazy(() => import('@/app/pages/admin/shop/AdminStoreProducts'));
const AdminStoreOrders = lazy(() => import('@/app/pages/admin/shop/AdminStoreOrders'));
const AdminStoreOrderDetail = lazy(() => import('@/app/pages/admin/shop/AdminStoreOrderDetail'));

function App() {
  return (
    <BrowserRouter>
      <NativeLifecycle />
      <PushRegistration />
      <CartProvider>
        <Suspense fallback={<RouteFallback />}>
          <Routes>
            <Route path="welcome" element={<LandingPage />} />
            <Route element={<AppLayout />}>
              <Route index element={<Home />} />
              <Route path="games" element={<Games />} />
              <Route path="games/:gameId/modes" element={<GameModes />} />
              <Route path="tournaments" element={<Tournaments />} />
              <Route path="tournaments/:id" element={<TournamentDetail />} />
              <Route path="leaderboard" element={<Leaderboard />} />
              <Route path="community" element={<Community />} />
              <Route path="partners" element={<Partners />} />
              <Route path="social-media" element={<SocialMedia />} />
              <Route path="partner-program" element={<PartnerProgramApply />} />
              <Route path="partner-program/videos" element={<PartnerProgramVideos />} />
              <Route path="partner-program/videos/:id" element={<PartnerProgramVideoDetail />} />
              <Route path="partner-program/feed" element={<CreatorsFeed />} />
              <Route path="giveaways" element={<Giveaways />} />
              <Route path="wallet" element={<WalletPage />} />
              <Route path="notifications" element={<Notifications />} />
              <Route path="support" element={<Support />} />
              <Route path="profile" element={<Profile />} />
              <Route path="arena-pass" element={<ArenaPass />} />
              <Route path="referral-leaderboard" element={<ReferralLeaderboard />} />
              <Route path="affiliate" element={<Affiliate />} />

              <Route path="shop" element={<Navigate to="/shop/coupons" replace />} />
              <Route path="shop/coupons" element={<ShopCoupons />} />
              <Route path="shop/coupons/:brandId" element={<CouponCheckout />} />
              <Route path="shop/my-coupons" element={<MyCoupons />} />
              <Route path="shop/store" element={<ShopStore />} />
              <Route path="shop/store/:productId" element={<ProductDetail />} />
              <Route path="shop/cart" element={<Cart />} />
              <Route path="shop/checkout" element={<Checkout />} />
              <Route path="shop/orders" element={<StoreOrders />} />
              <Route path="shop/wishlist" element={<Wishlist />} />

              <Route path="admin" element={<RequireAdmin />}>
                <Route index element={<AdminDashboard />} />
                <Route path="staff" element={<AdminStaff />} />
                <Route path="games" element={<AdminGames />} />
                <Route path="game-modes" element={<AdminGameModes />} />
                <Route path="tournaments" element={<AdminTournaments />} />
                <Route path="tournament-schedules" element={<AdminTournamentSchedulesPage />} />
                <Route path="tournaments/:id/bracket" element={<AdminBracket />} />
                <Route path="users" element={<AdminUsers />} />
                <Route path="wallet" element={<AdminWallet />} />
                <Route path="payment-settings" element={<AdminPaymentSettings />} />
                <Route path="community" element={<AdminCommunity />} />
                <Route path="partners" element={<AdminPartners />} />
                <Route path="social-media" element={<AdminSocialMedia />} />
                <Route path="partner-program" element={<AdminPartnerProgram />} />
                <Route path="partner-program-terms" element={<AdminPartnerProgramTerms />} />
                <Route path="platform-terms" element={<AdminPlatformTerms />} />
                <Route path="giveaways" element={<AdminGiveaways />} />
                <Route path="content" element={<AdminContent />} />
                <Route path="app-updates" element={<AdminAppUpdates />} />
                <Route path="support" element={<AdminSupport />} />
                <Route path="coupon-brands" element={<AdminCouponBrands />} />
                <Route path="coupon-orders" element={<AdminCouponOrders />} />
                <Route path="store-categories" element={<AdminStoreCategories />} />
                <Route path="store-products" element={<AdminStoreProducts />} />
                <Route path="store-orders" element={<AdminStoreOrders />} />
                <Route path="store-orders/:orderId" element={<AdminStoreOrderDetail />} />
                <Route path="arena-pass" element={<AdminArenaPass />} />
                <Route path="landing" element={<LandingAdminPage />} />
                <Route path="economy" element={<AdminEconomy />} />
                <Route path="affiliate" element={<AdminAffiliate />} />
              </Route>

              <Route path="*" element={<NotFound />} />
            </Route>
          </Routes>
        </Suspense>
      </CartProvider>
    </BrowserRouter>
  );
}

export default App;
