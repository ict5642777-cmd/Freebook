import React, { useEffect, useState } from 'react';
import {
  Store,
  Search,
  Plus,
  Bookmark,
  Tag,
  MapPin,
  SlidersHorizontal,
  Camera,
  Laptop,
  Armchair,
  Bike,
  Lamp,
  ShoppingBag,
  Sparkles,
  Star,
  MessageCircle,
  Share2,
  X,
  Check,
  Trash2,
  ExternalLink,
  Truck,
  ShieldCheck,
  ChevronRight,
  Image as ImageIcon,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { Avatar, FbSidebarItem, VerifiedBadge, formatRelativeTime } from './FbShared';

const MARKETPLACE_CATEGORIES = [
  { id: 'all', label: 'Browse all', icon: Store },
  { id: 'Cameras & Studio', label: 'Cameras & Studio', icon: Camera },
  { id: 'Electronics', label: 'Electronics', icon: Laptop },
  { id: 'Furniture', label: 'Furniture', icon: Armchair },
  { id: 'Vehicles', label: 'Vehicles', icon: Bike },
  { id: 'Home Goods', label: 'Home Goods', icon: Lamp },
  { id: 'Apparel', label: 'Apparel & Gear', icon: ShoppingBag },
];

const CONDITION_LABELS: Record<string, string> = {
  new: 'New',
  used_like_new: 'Used - Like New',
  used_good: 'Used - Good',
  used_fair: 'Used - Fair',
};

const DELIVERY_LABELS: Record<string, string> = {
  local_pickup: 'Local pickup only',
  shipping: 'Shipping available',
  pickup_or_shipping: 'Local pickup or shipping',
};

const PRESET_PRODUCT_IMAGES = [
  { label: 'Walnut Desk', url: '/src/assets/images/mkt_walnut_desk_1796714451741.jpg' },
  { label: 'Audio Interface', url: '/src/assets/images/mkt_audio_interface_1796714452158.jpg' },
  { label: 'Commuter E-Bike', url: '/src/assets/images/mkt_commuter_ebike_1796714454833.jpg' },
  { label: 'Camera Backpack', url: '/src/assets/images/mkt_camera_backpack_1796714454559.jpg' },
  { label: 'Brass Table Lamp', url: '/src/assets/images/mkt_brass_lamp_1796714454092.jpg' },
  { label: 'Cinema Gimbal', url: '/src/assets/images/story_camera_rig_1796710867759.jpg' },
  { label: 'Studio Monitors', url: '/src/assets/images/ad_creative_tech_1796709435449.jpg' },
];

function ListingImage({
  src,
  alt,
  className = '',
}: {
  src: string;
  alt: string;
  className?: string;
}) {
  const [broken, setBroken] = useState(false);

  if (!src || broken) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#E7F3FF] via-[#F0F2F5] to-[#E4E6EB] text-[#65676B] p-4 text-center ${className}`}
      >
        <ImageIcon className="h-8 w-8 mb-1.5 text-[#0866FF]" />
        <span className="text-[12px] font-medium line-clamp-2">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setBroken(true)}
      className={className}
    />
  );
}

export function MarketplaceView({
  currentUser,
  onOpenProfile,
  onOpenMessenger,
  onNavigate,
  onRefreshUser,
}: {
  currentUser: any;
  onOpenProfile: (userId: string) => void;
  onOpenMessenger: (peerId?: string) => void;
  onNavigate: (tab: string) => void;
  onRefreshUser: () => void;
}) {
  const [scope, setScope] = useState<'all' | 'saved' | 'selling' | 'stars'>('all');
  const [category, setCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [locationFilter, setLocationFilter] = useState('all');
  const [conditionFilter, setConditionFilter] = useState('all');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [sortBy, setSortBy] = useState<'newest' | 'price_asc' | 'price_desc'>('newest');
  const [showMobileFilters, setShowMobileFilters] = useState(false);

  const [listings, setListings] = useState<any[]>([]);
  const [counts, setCounts] = useState({ total: 0, saved: 0, selling: 0 });
  const [creators, setCreators] = useState<any[]>([]);
  const [gifts, setGifts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState('');

  // Product Detail Modal State
  const [detailData, setDetailData] = useState<{ listing: any; otherFromSeller: any[] } | null>(null);
  const [activePhotoIndex, setActivePhotoIndex] = useState(0);
  const [buyerMessage, setBuyerMessage] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Create Listing Modal State
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [formTitle, setFormTitle] = useState('');
  const [formPrice, setFormPrice] = useState('');
  const [formCategory, setFormCategory] = useState('Cameras & Studio');
  const [formCondition, setFormCondition] = useState<'new' | 'used_like_new' | 'used_good' | 'used_fair'>('used_like_new');
  const [formDelivery, setFormDelivery] = useState<'pickup_or_shipping' | 'local_pickup' | 'shipping'>('pickup_or_shipping');
  const [formLocation, setFormLocation] = useState(currentUser?.city || 'Los Angeles, CA');
  const [formDescription, setFormDescription] = useState('');
  const [formImageUrl, setFormImageUrl] = useState(PRESET_PRODUCT_IMAGES[0].url);

  async function loadMarketplace() {
    setLoading(true);
    try {
      if (scope === 'stars') {
        const [cRes, gRes, lRes] = await Promise.all([
          apiFetch('/api/creators'),
          apiFetch('/api/gifts/catalog'),
          apiFetch('/api/marketplace/listings'),
        ]);
        setCreators(cRes.creators || []);
        setGifts(gRes.gifts || []);
        setCounts(lRes.counts || { total: 0, saved: 0, selling: 0 });
      } else {
        const params = new URLSearchParams();
        params.set('scope', scope);
        if (searchQuery.trim()) params.set('q', searchQuery.trim());
        if (category !== 'all') params.set('category', category);
        if (conditionFilter !== 'all') params.set('condition', conditionFilter);
        if (locationFilter !== 'all') params.set('location', locationFilter);
        if (minPrice.trim()) params.set('minPrice', minPrice.trim());
        if (maxPrice.trim()) params.set('maxPrice', maxPrice.trim());
        params.set('sort', sortBy);

        const res = await apiFetch(`/api/marketplace/listings?${params.toString()}`);
        setListings(res.listings || []);
        setCounts(res.counts || { total: 0, saved: 0, selling: 0 });
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const timer = setTimeout(() => {
      loadMarketplace();
    }, 120);
    return () => clearTimeout(timer);
  }, [scope, category, searchQuery, locationFilter, conditionFilter, minPrice, maxPrice, sortBy]);

  async function openProductDetail(listingId: string) {
    const res = await apiFetch(`/api/marketplace/listings/${listingId}`);
    setDetailData(res);
    setActivePhotoIndex(0);
    setBuyerMessage(`Hi ${res.listing.seller_name.split(' ')[0]}, is this still available?`);
  }

  async function handleToggleSave(listingId: string, e?: React.MouseEvent) {
    e?.stopPropagation();
    const res = await apiFetch(`/api/marketplace/listings/${listingId}/save`, { method: 'POST' });
    setFeedback(res.saved ? 'Saved to your Marketplace saved items.' : 'Removed from saved items.');
    if (detailData?.listing?.id === listingId) {
      setDetailData((prev) => (prev ? { ...prev, listing: { ...prev.listing, is_saved: res.saved } } : null));
    }
    loadMarketplace();
  }

  async function handleSendMessage(e: React.FormEvent) {
    e.preventDefault();
    if (!detailData?.listing) return;
    setSendingMsg(true);
    try {
      const res = await apiFetch(`/api/marketplace/listings/${detailData.listing.id}/message`, {
        method: 'POST',
        body: JSON.stringify({ message: buyerMessage.trim() }),
      });
      setFeedback(`Message sent to ${detailData.listing.seller_name}!`);
      setBuyerMessage('');
      if (res.sellerId) {
        onRefreshUser();
      }
    } finally {
      setSendingMsg(false);
    }
  }

  async function handleUpdateListingStatus(listingId: string, status: 'available' | 'pending' | 'sold') {
    await apiFetch(`/api/marketplace/listings/${listingId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    setFeedback(`Listing marked as ${status}.`);
    if (detailData?.listing?.id === listingId) {
      setDetailData((prev) => (prev ? { ...prev, listing: { ...prev.listing, status } } : null));
    }
    loadMarketplace();
  }

  async function handleDeleteListing(listingId: string) {
    await apiFetch(`/api/marketplace/listings/${listingId}`, { method: 'DELETE' });
    setDetailData(null);
    setFeedback('Listing deleted from Marketplace.');
    loadMarketplace();
  }

  async function handleCreateListing(e: React.FormEvent) {
    e.preventDefault();
    if (!formTitle.trim() || !formPrice.trim()) return;
    setCreating(true);
    try {
      await apiFetch('/api/marketplace/listings', {
        method: 'POST',
        body: JSON.stringify({
          title: formTitle.trim(),
          priceUsd: Number(formPrice),
          category: formCategory,
          condition: formCondition,
          deliveryOptions: formDelivery,
          location: formLocation.trim() || 'Global',
          description: formDescription.trim() || 'Listed on Freebook Marketplace.',
          imageUrl: formImageUrl.trim() || PRESET_PRODUCT_IMAGES[0].url,
        }),
      });
      setCreateOpen(false);
      setFormTitle('');
      setFormPrice('');
      setFormDescription('');
      setScope('all');
      setCategory('all');
      setFeedback('Your listing is now live on Freebook Marketplace.');
      loadMarketplace();
    } finally {
      setCreating(false);
    }
  }

  async function handleBuyStarsPack(starsAmount: number, priceUsd: number) {
    await apiFetch('/api/stars/purchase', {
      method: 'POST',
      body: JSON.stringify({ starsAmount, priceUsd, providerKey: 'stripe' }),
    });
    setFeedback(`Purchased ${starsAmount.toLocaleString()} Stars for $${priceUsd.toFixed(2)}.`);
    onRefreshUser();
  }

  function handleResetFilters() {
    setSearchQuery('');
    setCategory('all');
    setLocationFilter('all');
    setConditionFilter('all');
    setMinPrice('');
    setMaxPrice('');
    setSortBy('newest');
  }

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    category !== 'all' ||
    locationFilter !== 'all' ||
    conditionFilter !== 'all' ||
    Boolean(minPrice.trim()) ||
    Boolean(maxPrice.trim()) ||
    sortBy !== 'newest';

  function handleShareListing(listingId: string) {
    navigator.clipboard?.writeText(`${window.location.origin}/?marketplace=${listingId}`).catch(() => {});
    setCopiedId(listingId);
    setTimeout(() => setCopiedId(null), 1800);
  }

  const activeCategoryLabel =
    MARKETPLACE_CATEGORIES.find((c) => c.id === category)?.label || "Today's picks";

  return (
    <div className="flex flex-col lg:flex-row min-h-[calc(100vh-56px)] bg-[#F0F2F5]">
      {/* FACEBOOK MARKETPLACE LEFT SIDEBAR */}
      <aside className="w-full lg:w-[340px] xl:w-[360px] shrink-0 bg-white border-b lg:border-b-0 lg:border-r border-[#CED0D4] p-3 sm:p-4 lg:sticky lg:top-14 lg:h-[calc(100vh-56px)] lg:overflow-y-auto fb-scrollbar">
        <div className="flex items-center justify-between gap-2 mb-3">
          <h1 className="text-[24px] font-bold tracking-tight text-[#050505]">Marketplace</h1>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#E7F3FF] px-3 py-1.5 text-[14px] font-semibold text-[#0866FF] hover:bg-[#DCEBFF] whitespace-nowrap shrink-0 lg:hidden"
          >
            <Plus className="h-4 w-4" />
            <span>Sell</span>
          </button>
        </div>

        {/* Product Search */}
        <div className="relative mb-3">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#65676B]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              if (scope === 'stars') setScope('all');
            }}
            placeholder="Search Marketplace"
            className="h-9 w-full rounded-full bg-[#F0F2F5] pl-9 pr-8 text-[14px] text-[#050505] placeholder-[#65676B] outline-none focus:bg-white focus:ring-2 focus:ring-[#0866FF]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#65676B] hover:text-[#050505]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Primary Scope Navigation */}
        <nav className="flex lg:flex-col gap-1 overflow-x-auto pb-1 lg:pb-0 no-scrollbar">
          <div className="shrink-0 lg:w-full">
            <FbSidebarItem
              icon={Store}
              label="Browse all"
              active={scope === 'all'}
              onClick={() => setScope('all')}
            />
          </div>
          <div className="shrink-0 lg:w-full">
            <FbSidebarItem
              icon={Bookmark}
              label={`Saved items${counts.saved > 0 ? ` (${counts.saved})` : ''}`}
              active={scope === 'saved'}
              onClick={() => setScope('saved')}
            />
          </div>
          <div className="shrink-0 lg:w-full">
            <FbSidebarItem
              icon={Tag}
              label={`Your listings${counts.selling > 0 ? ` (${counts.selling})` : ''}`}
              active={scope === 'selling'}
              onClick={() => setScope('selling')}
            />
          </div>
          <div className="shrink-0 lg:w-full">
            <FbSidebarItem
              icon={Sparkles}
              label="Stars & Creator Store"
              active={scope === 'stars'}
              onClick={() => setScope('stars')}
            />
          </div>
        </nav>

        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="hidden lg:flex mt-3 w-full items-center justify-center gap-1.5 rounded-md bg-[#E7F3FF] px-4 py-2 text-[15px] font-semibold text-[#0866FF] hover:bg-[#DCEBFF] transition-colors"
        >
          <Plus className="h-4 w-4" />
          <span>Create new listing</span>
        </button>

        {/* Mobile Filters Toggle */}
        <div className="mt-2 flex items-center justify-between lg:hidden">
          <button
            type="button"
            onClick={() => setShowMobileFilters((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#F0F2F5] px-3 py-1.5 text-[13px] font-semibold text-[#050505]"
          >
            <SlidersHorizontal className="h-4 w-4" />
            <span>Filters & Categories</span>
          </button>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="text-[13px] font-semibold text-[#0866FF]"
            >
              Reset
            </button>
          )}
        </div>

        {/* Filters & Categories Panel */}
        <div className={`${showMobileFilters ? 'block' : 'hidden'} lg:block`}>
          <div className="my-3 border-t border-[#CED0D4]" />

          {/* Filters */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-[15px] font-semibold text-[#050505]">Filters</h2>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="text-[13px] font-semibold text-[#0866FF] hover:underline"
                >
                  Reset all
                </button>
              )}
            </div>

            <div>
              <label className="block text-[12px] font-semibold text-[#65676B] mb-1">Location</label>
              <div className="relative">
                <MapPin className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#0866FF]" />
                <select
                  value={locationFilter}
                  onChange={(e) => setLocationFilter(e.target.value)}
                  className="w-full rounded-md bg-[#F0F2F5] pl-8 pr-3 py-2 text-[13px] font-medium text-[#050505] outline-none focus:ring-2 focus:ring-[#0866FF]"
                >
                  <option value="all">All locations (Global)</option>
                  <option value="los angeles">Los Angeles, CA</option>
                  <option value="dhaka">Dhaka, Bangladesh</option>
                  <option value="chattogram">Chattogram, Bangladesh</option>
                  <option value="austin">Austin, TX</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[12px] font-semibold text-[#65676B] mb-1">Price (USD)</label>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  min={0}
                  value={minPrice}
                  onChange={(e) => setMinPrice(e.target.value)}
                  placeholder="Min"
                  className="w-full rounded-md bg-[#F0F2F5] px-3 py-1.5 text-[13px] text-[#050505] placeholder-[#65676B] outline-none focus:ring-2 focus:ring-[#0866FF] tabular-nums"
                />
                <input
                  type="number"
                  min={0}
                  value={maxPrice}
                  onChange={(e) => setMaxPrice(e.target.value)}
                  placeholder="Max"
                  className="w-full rounded-md bg-[#F0F2F5] px-3 py-1.5 text-[13px] text-[#050505] placeholder-[#65676B] outline-none focus:ring-2 focus:ring-[#0866FF] tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[12px] font-semibold text-[#65676B] mb-1">Condition</label>
                <select
                  value={conditionFilter}
                  onChange={(e) => setConditionFilter(e.target.value)}
                  className="w-full rounded-md bg-[#F0F2F5] px-2.5 py-1.5 text-[13px] font-medium text-[#050505] outline-none focus:ring-2 focus:ring-[#0866FF]"
                >
                  <option value="all">Any</option>
                  <option value="new">New</option>
                  <option value="used_like_new">Like New</option>
                  <option value="used_good">Good</option>
                  <option value="used_fair">Fair</option>
                </select>
              </div>
              <div>
                <label className="block text-[12px] font-semibold text-[#65676B] mb-1">Sort by</label>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as any)}
                  className="w-full rounded-md bg-[#F0F2F5] px-2.5 py-1.5 text-[13px] font-medium text-[#050505] outline-none focus:ring-2 focus:ring-[#0866FF]"
                >
                  <option value="newest">Newest first</option>
                  <option value="price_asc">Price: Low–High</option>
                  <option value="price_desc">Price: High–Low</option>
                </select>
              </div>
            </div>
          </div>

          <div className="my-3 border-t border-[#CED0D4]" />

          {/* Category Navigation */}
          <div>
            <h2 className="text-[15px] font-semibold text-[#050505] mb-1.5">Categories</h2>
            <div className="space-y-0.5">
              {MARKETPLACE_CATEGORIES.map((cat) => {
                const active = category === cat.id && scope !== 'stars';
                const Icon = cat.icon;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      setCategory(cat.id);
                      if (scope === 'stars') setScope('all');
                    }}
                    className={`flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left transition-colors ${
                      active ? 'bg-[#E7F3FF] text-[#050505]' : 'text-[#050505] hover:bg-[#F2F2F2]'
                    }`}
                  >
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                        active ? 'bg-[#0866FF] text-white' : 'bg-[#E4E6EB] text-[#050505]'
                      }`}
                    >
                      <Icon className="h-[18px] w-[18px]" />
                    </span>
                    <span className="text-[15px] font-medium truncate">{cat.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </aside>

      {/* MAIN MARKETPLACE CANVAS */}
      <div className="flex-1 min-w-0 p-3 sm:p-5 lg:p-6 pb-20">
        <div className="mx-auto max-w-[1260px] space-y-4">
          {feedback && (
            <div className="fb-card flex items-center justify-between gap-3 bg-[#E7F3FF] px-4 py-2.5 text-[14px] font-medium text-[#050505]">
              <span>{feedback}</span>
              <button
                type="button"
                onClick={() => setFeedback('')}
                className="text-[13px] font-semibold text-[#0866FF] hover:underline"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Horizontal Category Strip on smaller screens / quick jump */}
          {scope !== 'stars' && (
            <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar lg:hidden">
              {MARKETPLACE_CATEGORIES.map((cat) => {
                const active = category === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategory(cat.id)}
                    className={`rounded-full px-3.5 py-1.5 text-[13px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
                      active
                        ? 'bg-[#E7F3FF] text-[#0866FF]'
                        : 'bg-white text-[#050505] border border-[#CED0D4]'
                    }`}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>
          )}

          {scope === 'stars' ? (
            /* CREATOR STARS & SUBSCRIPTIONS STORE */
            <div className="space-y-4">
              <div className="fb-card p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                  <div>
                    <h2 className="text-[20px] font-bold text-[#050505]">Freebook Stars Bundles</h2>
                    <p className="text-[13px] text-[#65676B]">
                      Support your favorite creators on Watch, Reels, and Feed posts · Balance:{' '}
                      <span className="font-semibold text-[#050505] tabular-nums">
                        {Number(currentUser?.star_balance || 0).toLocaleString()} Stars
                      </span>
                    </p>
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  {[
                    { stars: 100, price: 1.99, label: 'Starter Pack' },
                    { stars: 500, price: 8.99, label: 'Supporter Pack' },
                    { stars: 1200, price: 19.99, label: 'Superfan Pack' },
                  ].map((pack) => (
                    <div
                      key={pack.stars}
                      className="rounded-lg border border-[#CED0D4] p-4 flex flex-col justify-between gap-3 bg-white"
                    >
                      <div>
                        <div className="flex items-center gap-1.5 text-[17px] font-bold text-[#050505]">
                          <Star className="h-5 w-5 fill-[#F7B125] text-[#F7B125]" />
                          <span className="tabular-nums">{pack.stars.toLocaleString()} Stars</span>
                        </div>
                        <p className="text-[13px] text-[#65676B] mt-0.5">{pack.label}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleBuyStarsPack(pack.stars, pack.price)}
                        className="w-full rounded-md bg-[#0866FF] py-2 text-[14px] font-semibold text-white hover:bg-[#0055E5] tabular-nums"
                      >
                        Buy for ${pack.price.toFixed(2)}
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="fb-card p-5">
                <div className="flex items-center justify-between gap-2 mb-4">
                  <div>
                    <h2 className="text-[20px] font-bold text-[#050505]">Creator Subscriptions & Virtual Gifts</h2>
                    <p className="text-[13px] text-[#65676B]">Monthly supporter memberships and virtual post gifts.</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('monetization')}
                    className="text-[14px] font-semibold text-[#0866FF] hover:underline whitespace-nowrap shrink-0"
                  >
                    Monetization Center
                  </button>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  {creators.map((c) => (
                    <div
                      key={c.id}
                      className="rounded-lg border border-[#CED0D4] p-3.5 flex items-center justify-between gap-3 bg-white"
                    >
                      <button
                        type="button"
                        onClick={() => onOpenProfile(c.id)}
                        className="flex items-center gap-3 text-left min-w-0"
                      >
                        <Avatar src={c.avatar_url} name={c.full_name} size={48} />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1 font-bold text-[15px] text-[#050505] truncate">
                            <span>{c.full_name}</span>
                            {Boolean(c.is_verified) && <VerifiedBadge size={14} />}
                          </div>
                          <div className="text-[13px] text-[#65676B] truncate">{c.category}</div>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => onNavigate('monetization')}
                        className="rounded-md bg-[#E7F3FF] px-3 py-1.5 text-[13px] font-semibold text-[#0866FF] hover:bg-[#DCEBFF] shrink-0 tabular-nums"
                      >
                        ${Number(c.subscription_price_usd || 4.99).toFixed(2)}/mo
                      </button>
                    </div>
                  ))}
                </div>
                {gifts.length > 0 && (
                  <div className="mt-4 pt-3 border-t border-[#CED0D4] flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-[#65676B]">
                    <span>Available post gifts:</span>
                    {gifts.map((g) => (
                      <span key={g.id} className="font-medium text-[#050505]">
                        {g.name_en} ({g.star_cost} ★)
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* FACEBOOK MARKETPLACE LISTINGS GRID */
            <>
              {/* Header Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-[20px] font-bold text-[#050505]">
                    {scope === 'saved'
                      ? 'Saved items'
                      : scope === 'selling'
                      ? 'Your listings'
                      : category === 'all'
                      ? "Today's picks"
                      : activeCategoryLabel}
                  </h2>
                  <p className="text-[13px] text-[#65676B]">
                    <span className="tabular-nums">{listings.length}</span>{' '}
                    {listings.length === 1 ? 'listing' : 'listings'}
                    {locationFilter !== 'all' ? ` · ${locationFilter}` : ' · Global & local pickup'}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="hidden sm:inline-flex items-center gap-1 text-[14px] font-semibold text-[#0866FF]">
                    <MapPin className="h-4 w-4" />
                    <span>
                      {locationFilter === 'all'
                        ? currentUser?.city || 'Global Marketplace'
                        : locationFilter}
                    </span>
                  </span>
                </div>
              </div>

              {loading ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3.5">
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                    <div key={n} className="space-y-2 animate-pulse">
                      <div className="aspect-square rounded-lg bg-[#E4E6EB]" />
                      <div className="h-4 w-16 rounded bg-[#E4E6EB]" />
                      <div className="h-4 w-4/5 rounded bg-[#E4E6EB]" />
                      <div className="h-3 w-1/2 rounded bg-[#E4E6EB]" />
                    </div>
                  ))}
                </div>
              ) : listings.length === 0 ? (
                <div className="fb-card p-10 text-center space-y-3">
                  <Store className="h-10 w-10 mx-auto text-[#65676B]" />
                  <h3 className="text-[18px] font-bold text-[#050505]">No matching listings found</h3>
                  <p className="text-[14px] text-[#65676B] max-w-md mx-auto">
                    {scope === 'saved'
                      ? 'Items you save while browsing Marketplace will appear here.'
                      : scope === 'selling'
                      ? 'You have not listed any items yet. Create a listing to reach local and global buyers.'
                      : 'Try adjusting your search keywords, price range, or category filters.'}
                  </p>
                  <div className="flex items-center justify-center gap-2 pt-1">
                    {hasActiveFilters && (
                      <button
                        type="button"
                        onClick={handleResetFilters}
                        className="rounded-md bg-[#E4E6EB] px-4 py-2 text-[14px] font-semibold text-[#050505] hover:bg-[#D8DADF]"
                      >
                        Reset filters
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setCreateOpen(true)}
                      className="rounded-md bg-[#0866FF] px-4 py-2 text-[14px] font-semibold text-white hover:bg-[#0055E5]"
                    >
                      Create new listing
                    </button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3.5">
                  {listings.map((item) => (
                    <div
                      key={item.id}
                      onClick={() => openProductDetail(item.id)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          openProductDetail(item.id);
                        }
                      }}
                      className="group cursor-pointer text-left focus:outline-none"
                    >
                      <div className="relative aspect-square w-full overflow-hidden rounded-lg bg-white border border-[#CED0D4]/60 shadow-[0_1px_2px_rgba(0,0,0,0.06)] transition-transform duration-150 group-hover:-translate-y-0.5">
                        <ListingImage
                          src={item.image_url}
                          alt={item.title}
                          className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                        />

                        {/* Save Bookmark Button */}
                        <button
                          type="button"
                          onClick={(e) => handleToggleSave(item.id, e)}
                          aria-label={item.is_saved ? 'Remove from saved' : 'Save listing'}
                          className={`absolute top-2 right-2 flex h-8 w-8 items-center justify-center rounded-full shadow-sm transition-opacity ${
                            item.is_saved
                              ? 'bg-white text-[#0866FF] opacity-100'
                              : 'bg-black/55 text-white opacity-90 lg:opacity-0 lg:group-hover:opacity-100 hover:bg-black/75'
                          }`}
                        >
                          <Bookmark className={`h-4 w-4 ${item.is_saved ? 'fill-[#0866FF]' : ''}`} />
                        </button>

                        {/* Status Scrim Overlay only for Pending / Sold */}
                        {item.status !== 'available' && (
                          <div className="absolute inset-x-0 bottom-0 bg-black/65 px-2.5 py-1 text-[12px] font-semibold text-white uppercase tracking-wide">
                            {item.status}
                          </div>
                        )}
                      </div>

                      {/* Clean Unboxed Product Metadata (Facebook Marketplace Style) */}
                      <div className="pt-2 px-0.5">
                        <div className="text-[17px] font-bold text-[#050505] leading-snug tabular-nums">
                          {Number(item.price_usd) === 0 ? 'Free' : `$${Number(item.price_usd).toLocaleString()}`}
                        </div>
                        <div className="text-[15px] font-normal text-[#050505] leading-snug line-clamp-2 mt-0.5">
                          {item.title}
                        </div>
                        <div className="mt-0.5 flex items-center gap-1 text-[13px] text-[#65676B] truncate">
                          <span className="truncate">{item.location}</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* FACEBOOK MARKETPLACE PRODUCT DETAIL LIGHTBOX MODAL */}
      {detailData?.listing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-0 sm:p-4">
          <div className="relative flex h-full w-full max-w-[1160px] sm:h-[90vh] sm:max-h-[780px] flex-col lg:flex-row overflow-hidden sm:rounded-xl bg-white shadow-2xl">
            {/* Close Button */}
            <button
              type="button"
              onClick={() => setDetailData(null)}
              aria-label="Close product details"
              className="absolute top-3 left-3 z-20 flex h-9 w-9 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80"
            >
              <X className="h-5 w-5" />
            </button>

            {/* Left Column: Dark Media Stage */}
            <div className="relative flex flex-col justify-between bg-[#18191A] lg:w-[60%] h-[42vh] sm:h-[48vh] lg:h-full shrink-0">
              <div className="flex-1 flex items-center justify-center overflow-hidden p-2 sm:p-6">
                <ListingImage
                  src={detailData.listing.images?.[activePhotoIndex] || detailData.listing.image_url}
                  alt={detailData.listing.title}
                  className="max-h-full max-w-full rounded-md object-contain"
                />
              </div>

              {Array.isArray(detailData.listing.images) && detailData.listing.images.length > 1 && (
                <div className="flex items-center justify-center gap-2 pb-3 px-4 overflow-x-auto">
                  {detailData.listing.images.map((imgUrl: string, idx: number) => (
                    <button
                      key={`${imgUrl}-${idx}`}
                      type="button"
                      onClick={() => setActivePhotoIndex(idx)}
                      className={`h-14 w-14 overflow-hidden rounded-md border-2 transition-opacity ${
                        idx === activePhotoIndex ? 'border-[#0866FF] opacity-100' : 'border-transparent opacity-60 hover:opacity-90'
                      }`}
                    >
                      <ListingImage src={imgUrl} alt={`Thumbnail ${idx + 1}`} className="h-full w-full object-cover" />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Right Column: Product Details, Actions & Seller Information */}
            <div className="flex-1 overflow-y-auto bg-white p-4 sm:p-5 space-y-4 fb-scrollbar">
              {/* Title, Price, Location */}
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h2 className="text-[22px] font-bold text-[#050505] leading-snug">
                    {detailData.listing.title}
                  </h2>
                </div>
                <div className="mt-1 text-[20px] font-bold text-[#050505] tabular-nums">
                  {Number(detailData.listing.price_usd) === 0
                    ? 'Free'
                    : `$${Number(detailData.listing.price_usd).toLocaleString()}`}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[13px] text-[#65676B]">
                  <span>Listed {formatRelativeTime(detailData.listing.created_at)}</span>
                  <span aria-hidden="true">·</span>
                  <span>{detailData.listing.location}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{Number(detailData.listing.views_count || 0)} views</span>
                  {detailData.listing.status !== 'available' && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold text-[#D92D20] uppercase">{detailData.listing.status}</span>
                    </>
                  )}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center gap-2">
                {detailData.listing.seller_id !== currentUser.id ? (
                  <button
                    type="button"
                    onClick={() => onOpenMessenger(detailData.listing.seller_id)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-md bg-[#0866FF] px-4 py-2 text-[14px] font-semibold text-white hover:bg-[#0055E5] whitespace-nowrap"
                  >
                    <MessageCircle className="h-4 w-4" />
                    <span>Message</span>
                  </button>
                ) : (
                  <div className="flex-1 flex flex-wrap items-center gap-2">
                    {detailData.listing.status !== 'sold' ? (
                      <button
                        type="button"
                        onClick={() => handleUpdateListingStatus(detailData.listing.id, 'sold')}
                        className="flex-1 rounded-md bg-[#0866FF] px-3 py-2 text-[14px] font-semibold text-white hover:bg-[#0055E5] whitespace-nowrap"
                      >
                        Mark as Sold
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleUpdateListingStatus(detailData.listing.id, 'available')}
                        className="flex-1 rounded-md bg-[#E7F3FF] px-3 py-2 text-[14px] font-semibold text-[#0866FF] hover:bg-[#DCEBFF] whitespace-nowrap"
                      >
                        Mark as Available
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDeleteListing(detailData.listing.id)}
                      className="inline-flex items-center gap-1 rounded-md bg-[#E4E6EB] px-3 py-2 text-[14px] font-semibold text-[#D92D20] hover:bg-[#D8DADF]"
                      title="Delete listing"
                    >
                      <Trash2 className="h-4 w-4" />
                      <span>Delete</span>
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => handleToggleSave(detailData.listing.id)}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-[14px] font-semibold whitespace-nowrap ${
                    detailData.listing.is_saved
                      ? 'bg-[#E7F3FF] text-[#0866FF]'
                      : 'bg-[#E4E6EB] text-[#050505] hover:bg-[#D8DADF]'
                  }`}
                >
                  <Bookmark className={`h-4 w-4 ${detailData.listing.is_saved ? 'fill-[#0866FF]' : ''}`} />
                  <span>{detailData.listing.is_saved ? 'Saved' : 'Save'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleShareListing(detailData.listing.id)}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#E4E6EB] px-3.5 py-2 text-[14px] font-semibold text-[#050505] hover:bg-[#D8DADF] whitespace-nowrap"
                >
                  {copiedId === detailData.listing.id ? <Check className="h-4 w-4 text-[#31A24C]" /> : <Share2 className="h-4 w-4" />}
                  <span>{copiedId === detailData.listing.id ? 'Copied' : 'Share'}</span>
                </button>
              </div>

              {/* Send Seller a Message Card (Buyer View) */}
              {detailData.listing.seller_id !== currentUser.id && (
                <form onSubmit={handleSendMessage} className="rounded-lg border border-[#CED0D4] p-3 space-y-2.5">
                  <div className="flex items-center gap-1.5 text-[13px] font-semibold text-[#050505]">
                    <MessageCircle className="h-4 w-4 text-[#0866FF]" />
                    <span>Send seller a message</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={buyerMessage}
                      onChange={(e) => setBuyerMessage(e.target.value)}
                      placeholder="Is this still available?"
                      className="flex-1 rounded-full bg-[#F0F2F5] px-3.5 py-2 text-[14px] text-[#050505] outline-none focus:ring-2 focus:ring-[#0866FF]"
                    />
                    <button
                      type="submit"
                      disabled={sendingMsg}
                      className="rounded-md bg-[#0866FF] px-4 py-2 text-[14px] font-semibold text-white hover:bg-[#0055E5] disabled:opacity-60"
                    >
                      {sendingMsg ? 'Sending...' : 'Send'}
                    </button>
                  </div>
                </form>
              )}

              <div className="border-t border-[#CED0D4]" />

              {/* Product Details Specification */}
              <div className="space-y-2.5">
                <h3 className="text-[16px] font-bold text-[#050505]">Details</h3>
                <div className="space-y-1.5 text-[14px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#65676B]">Condition</span>
                    <span className="font-medium text-[#050505]">
                      {CONDITION_LABELS[detailData.listing.condition] || detailData.listing.condition}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#65676B]">Category</span>
                    <span className="font-medium text-[#050505]">{detailData.listing.category}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#65676B]">Delivery</span>
                    <span className="inline-flex items-center gap-1 font-medium text-[#050505]">
                      <Truck className="h-3.5 w-3.5 text-[#65676B]" />
                      {DELIVERY_LABELS[detailData.listing.delivery_options] || 'Local pickup'}
                    </span>
                  </div>
                </div>
                <p className="pt-1 text-[14px] leading-relaxed text-[#050505] whitespace-pre-wrap">
                  {detailData.listing.description}
                </p>
              </div>

              <div className="border-t border-[#CED0D4]" />

              {/* Seller Information */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-[16px] font-bold text-[#050505]">Seller information</h3>
                  <button
                    type="button"
                    onClick={() => {
                      const sellerId = detailData.listing.seller_id;
                      setDetailData(null);
                      onOpenProfile(sellerId);
                    }}
                    className="inline-flex items-center gap-0.5 text-[14px] font-semibold text-[#0866FF] hover:underline"
                  >
                    <span>Seller details</span>
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      const sellerId = detailData.listing.seller_id;
                      setDetailData(null);
                      onOpenProfile(sellerId);
                    }}
                    className="flex items-center gap-3 text-left min-w-0"
                  >
                    <Avatar src={detailData.listing.seller_avatar} name={detailData.listing.seller_name} size={48} />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1 font-semibold text-[15px] text-[#050505] truncate">
                        <span>{detailData.listing.seller_name}</span>
                        {Boolean(detailData.listing.seller_verified) && <VerifiedBadge size={14} />}
                      </div>
                      <div className="text-[13px] text-[#65676B]">
                        Joined Freebook in{' '}
                        {detailData.listing.seller_joined_at
                          ? new Date(detailData.listing.seller_joined_at).getFullYear()
                          : 2026}{' '}
                        · <span className="tabular-nums">{Number(detailData.listing.seller_active_count || 1)}</span> active listings
                      </div>
                    </div>
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-[#65676B]">
                  {detailData.listing.seller_city && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5" />
                      {detailData.listing.seller_city}
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1">
                    <ShieldCheck className="h-3.5 w-3.5 text-[#31A24C]" />
                    <span>
                      {Boolean(detailData.listing.seller_verified) ? 'Verified Freebook Seller' : 'Community Member'}
                    </span>
                  </span>
                </div>
              </div>

              {/* More From This Seller */}
              {Array.isArray(detailData.otherFromSeller) && detailData.otherFromSeller.length > 0 && (
                <>
                  <div className="border-t border-[#CED0D4]" />
                  <div className="space-y-2.5">
                    <h3 className="text-[15px] font-bold text-[#050505]">
                      More from {detailData.listing.seller_name}
                    </h3>
                    <div className="grid grid-cols-2 gap-2.5">
                      {detailData.otherFromSeller.map((other: any) => (
                        <button
                          key={other.id}
                          type="button"
                          onClick={() => openProductDetail(other.id)}
                          className="text-left rounded-lg border border-[#CED0D4] overflow-hidden hover:bg-[#F2F2F2] transition-colors"
                        >
                          <div className="aspect-[4/3] w-full bg-[#F0F2F5]">
                            <ListingImage src={other.image_url} alt={other.title} className="h-full w-full object-cover" />
                          </div>
                          <div className="p-2">
                            <div className="text-[14px] font-bold text-[#050505] tabular-nums">
                              ${Number(other.price_usd).toLocaleString()}
                            </div>
                            <div className="text-[13px] text-[#050505] truncate">{other.title}</div>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* CREATE NEW MARKETPLACE LISTING MODAL */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-[560px] max-h-[90vh] overflow-y-auto rounded-xl bg-white shadow-2xl fb-scrollbar">
            <div className="flex items-center justify-between border-b border-[#CED0D4] px-5 py-3.5">
              <h2 className="text-[20px] font-bold text-[#050505]">Create new listing</h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-[#E4E6EB] text-[#050505] hover:bg-[#D8DADF]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateListing} className="p-5 space-y-4">
              <div>
                <label className="block text-[13px] font-semibold text-[#050505] mb-1.5">Product photo</label>
                <div className="grid grid-cols-4 gap-2 mb-2">
                  {PRESET_PRODUCT_IMAGES.slice(0, 4).map((preset) => (
                    <button
                      key={preset.url}
                      type="button"
                      onClick={() => setFormImageUrl(preset.url)}
                      className={`overflow-hidden rounded-lg border-2 ${
                        formImageUrl === preset.url ? 'border-[#0866FF]' : 'border-transparent'
                      }`}
                    >
                      <img
                        src={preset.url}
                        alt={preset.label}
                        referrerPolicy="no-referrer"
                        className="h-16 w-full object-cover"
                      />
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  value={formImageUrl}
                  onChange={(e) => setFormImageUrl(e.target.value)}
                  placeholder="Photo URL (/src/assets/... or https://...)"
                  className="fb-input text-[14px]"
                />
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[13px] font-semibold text-[#050505] mb-1">Title</label>
                  <input
                    type="text"
                    required
                    value={formTitle}
                    onChange={(e) => setFormTitle(e.target.value)}
                    placeholder="What are you selling?"
                    className="fb-input text-[14px]"
                  />
                </div>
                <div>
                  <label className="block text-[13px] font-semibold text-[#050505] mb-1">Price (USD)</label>
                  <input
                    type="number"
                    required
                    min={0}
                    step="1"
                    value={formPrice}
                    onChange={(e) => setFormPrice(e.target.value)}
                    placeholder="e.g. 250"
                    className="fb-input text-[14px] tabular-nums"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[13px] font-semibold text-[#050505] mb-1">Category</label>
                  <select
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value)}
                    className="fb-input text-[14px]"
                  >
                    {MARKETPLACE_CATEGORIES.filter((c) => c.id !== 'all').map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[13px] font-semibold text-[#050505] mb-1">Condition</label>
                  <select
                    value={formCondition}
                    onChange={(e) => setFormCondition(e.target.value as any)}
                    className="fb-input text-[14px]"
                  >
                    <option value="new">New</option>
                    <option value="used_like_new">Used - Like New</option>
                    <option value="used_good">Used - Good</option>
                    <option value="used_fair">Used - Fair</option>
                  </select>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[13px] font-semibold text-[#050505] mb-1">Location</label>
                  <input
                    type="text"
                    value={formLocation}
                    onChange={(e) => setFormLocation(e.target.value)}
                    placeholder="City, Country"
                    className="fb-input text-[14px]"
                  />
                </div>
                <div>
                  <label className="block text-[13px] font-semibold text-[#050505] mb-1">Delivery options</label>
                  <select
                    value={formDelivery}
                    onChange={(e) => setFormDelivery(e.target.value as any)}
                    className="fb-input text-[14px]"
                  >
                    <option value="pickup_or_shipping">Local pickup or shipping</option>
                    <option value="local_pickup">Local pickup only</option>
                    <option value="shipping">Shipping available</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[13px] font-semibold text-[#050505] mb-1">Description</label>
                <textarea
                  rows={3}
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  placeholder="Describe specs, condition, and pickup/shipping details..."
                  className="w-full rounded-md border border-[#CED0D4] bg-white px-3 py-2 text-[14px] text-[#050505] outline-none focus:border-[#0866FF]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#CED0D4]">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="rounded-md bg-[#E4E6EB] px-4 py-2 text-[14px] font-semibold text-[#050505] hover:bg-[#D8DADF]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating || !formTitle.trim() || !formPrice.trim()}
                  className="rounded-md bg-[#0866FF] px-5 py-2 text-[14px] font-semibold text-white hover:bg-[#0055E5] disabled:opacity-50"
                >
                  {creating ? 'Publishing...' : 'Publish listing'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
