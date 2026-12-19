import { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion as Motion } from 'framer-motion';
import { CATALOGUES, BRAND_COLOURS } from '../demo/catalogues';
import { createShopState } from '../demo/engine';
import { exitDemo, loadState, resumeDemo, startDemo } from '../demo/storage';
import { imageFileToDataUrl } from '../demo/images';

// "See How It Works": set up a demo shop in the browser, then run it like a real seller.
export default function DemoStart() {
  const [existing, setExisting] = useState(() => loadState());
  const [shopName, setShopName] = useState('');
  const [firstName, setFirstName] = useState('');
  const [brandColor, setBrandColor] = useState(BRAND_COLOURS[0].hex);
  const [logoUrl, setLogoUrl] = useState(null);
  const [catalogueId, setCatalogueId] = useState(CATALOGUES[0].id);
  const [error, setError] = useState('');
  const [starting, setStarting] = useState(false);

  const displayName = shopName.trim() || 'Your Shop';
  const catalogue = CATALOGUES.find((c) => c.id === catalogueId);

  const onLogo = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      setLogoUrl(await imageFileToDataUrl(file, 256, 'image/png'));
      setError('');
    } catch (err) {
      setError(err.message);
    }
  };

  const open = (event) => {
    event.preventDefault();
    if (!shopName.trim()) {
      setError('Give your shop a name.');
      return;
    }
    setStarting(true);
    try {
      startDemo(createShopState({ shopName, firstName: firstName.trim(), brandColor, logoUrl, catalogueId }));
      window.location.assign('/seller/dashboard');
    } catch (err) {
      setError(err.message);
      setStarting(false);
    }
  };

  const carryOn = () => {
    resumeDemo();
    window.location.assign('/seller/dashboard');
  };

  const startOver = () => {
    exitDemo({ discard: true });
    setExisting(null);
  };

  return (
    <div className="min-h-screen bg-black text-white font-cinematic">
      <header className="max-w-6xl mx-auto px-6 py-6 flex items-center justify-between">
        <Link to="/" className="font-black tracking-widest text-sm text-cinematic-light">BUYTREE</Link>
        <Link to="/waitlist" className="text-xs font-bold uppercase tracking-widest text-white/60 hover:text-white">
          Get early access
        </Link>
      </header>

      <main className="max-w-6xl mx-auto px-6 pb-24">
        <Motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}>
          <p className="text-cinematic-light text-xs font-bold uppercase tracking-[0.3em] mt-6">See how it works</p>
          <h1 className="text-5xl sm:text-7xl font-black tracking-tighter leading-[0.95] mt-4 max-w-3xl">
            Open a shop. Watch the orders come in.
          </h1>
          <p className="text-white/60 text-lg mt-6 max-w-2xl leading-relaxed">
            Set up a demo shop in a few seconds. Simulated customers will start buying, and you run it from the same
            dashboard real sellers use. It all happens in your browser: no account, no real money.
          </p>
        </Motion.div>

        {existing && (
          <div className="mt-10 rounded-2xl border border-white/15 bg-white/5 p-6 flex flex-col sm:flex-row sm:items-center gap-4 justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-white/50">Your demo shop</p>
              <p className="text-2xl font-black mt-1">{existing.shop.shop_name}</p>
              <p className="text-sm text-white/50 mt-1">
                {existing.orders.length} order{existing.orders.length === 1 ? '' : 's'} so far
              </p>
            </div>
            <div className="flex gap-3">
              <button type="button" onClick={carryOn} className="px-6 py-3 rounded-full bg-cinematic-light text-black text-sm font-bold">
                Continue
              </button>
              <button type="button" onClick={startOver} className="px-6 py-3 rounded-full border border-white/30 text-sm font-bold hover:bg-white/10">
                Start over
              </button>
            </div>
          </div>
        )}

        {!existing && (
          <form onSubmit={open} className="mt-12 grid lg:grid-cols-[1fr_380px] gap-12">
            <div className="space-y-10">
              <section className="grid sm:grid-cols-2 gap-6">
                <label className="block">
                  <span className="text-xs font-bold uppercase tracking-[0.2em] text-white/50">Shop name</span>
                  <input
                    value={shopName}
                    onChange={(e) => setShopName(e.target.value)}
                    maxLength={40}
                    placeholder="e.g. Ada's Corner"
                    className="mt-3 w-full bg-transparent border-b-2 border-white/20 focus:border-cinematic-light outline-none py-3 text-2xl font-bold placeholder:text-white/25"
                    autoFocus
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-bold uppercase tracking-[0.2em] text-white/50">Your first name (optional)</span>
                  <input
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    maxLength={30}
                    placeholder="e.g. Ada"
                    className="mt-3 w-full bg-transparent border-b-2 border-white/20 focus:border-cinematic-light outline-none py-3 text-2xl font-bold placeholder:text-white/25"
                  />
                </label>
              </section>

              <section>
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-white/50">What do you sell?</p>
                <p className="text-sm text-white/40 mt-1">We'll stock your shop with sample products. You can edit them or add your own.</p>
                <div className="mt-4 grid sm:grid-cols-3 gap-4">
                  {CATALOGUES.map((c) => (
                    <button
                      type="button"
                      key={c.id}
                      onClick={() => setCatalogueId(c.id)}
                      aria-pressed={catalogueId === c.id}
                      className={`text-left rounded-2xl overflow-hidden border-2 transition-colors ${
                        catalogueId === c.id ? 'border-cinematic-light' : 'border-white/10 hover:border-white/30'
                      }`}
                    >
                      <img src={c.cover} alt="" className="h-28 w-full object-cover" loading="lazy" />
                      <div className="p-4">
                        <p className="font-bold">{c.label}</p>
                        <p className="text-xs text-white/50 mt-1">{c.blurb}</p>
                        <p className="text-xs text-white/40 mt-2">{c.products.length} products</p>
                      </div>
                    </button>
                  ))}
                </div>
              </section>

              <section className="grid sm:grid-cols-2 gap-8">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.2em] text-white/50">Brand colour</p>
                  <div className="mt-4 flex flex-wrap gap-3">
                    {BRAND_COLOURS.map((c) => (
                      <button
                        type="button"
                        key={c.hex}
                        onClick={() => setBrandColor(c.hex)}
                        aria-label={c.name}
                        aria-pressed={brandColor === c.hex}
                        title={c.name}
                        className={`h-10 w-10 rounded-full border-2 ${brandColor === c.hex ? 'border-white scale-110' : 'border-transparent'} transition-transform`}
                        style={{ backgroundColor: c.hex }}
                      />
                    ))}
                  </div>
                </div>
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.2em] text-white/50">Logo (optional)</p>
                  <div className="mt-4 flex items-center gap-4">
                    <label className="cursor-pointer px-5 py-2.5 rounded-full border border-white/30 text-sm font-bold hover:bg-white/10">
                      {logoUrl ? 'Change logo' : 'Upload logo'}
                      <input type="file" accept="image/*" onChange={onLogo} className="hidden" />
                    </label>
                    {logoUrl && (
                      <button type="button" onClick={() => setLogoUrl(null)} className="text-sm text-white/50 hover:text-white">
                        Remove
                      </button>
                    )}
                  </div>
                </div>
              </section>

              {error && <p className="text-red-400 text-sm font-bold" role="alert">{error}</p>}

              <button
                type="submit"
                disabled={starting}
                className="w-full sm:w-auto px-10 py-4 rounded-full bg-cinematic-light text-black text-lg font-bold hover:opacity-90 disabled:opacity-50"
              >
                {starting ? 'Opening…' : 'Open my shop'}
              </button>
            </div>

            {/* Live preview of the storefront header */}
            <aside className="lg:sticky lg:top-8 self-start">
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-white/50 mb-4">Your storefront</p>
              <div className="rounded-2xl overflow-hidden bg-white text-zinc-900 shadow-2xl">
                <div className="relative h-44 bg-black">
                  <img src={catalogue.cover} alt="" className="absolute inset-0 h-full w-full object-cover opacity-50" />
                  <div className="absolute inset-0" style={{ background: `linear-gradient(to top right, ${brandColor}, transparent)` }} />
                  <div className="absolute left-5 bottom-5 right-5 flex items-end gap-3">
                    {logoUrl ? (
                      <img src={logoUrl} alt="" className="h-12 w-12 rounded-full object-cover bg-white border-2 border-white" />
                    ) : (
                      <div className="h-12 w-12 rounded-full flex items-center justify-center text-white font-black text-lg border-2 border-white/60" style={{ backgroundColor: brandColor }}>
                        {displayName.charAt(0).toUpperCase()}
                      </div>
                    )}
                    <p className="text-white text-3xl font-black tracking-tight leading-none break-words min-w-0">{displayName}</p>
                  </div>
                </div>
                <div className="p-5 grid grid-cols-3 gap-3">
                  {catalogue.products.slice(0, 3).map((p) => (
                    <div key={p.name}>
                      <img src={p.image} alt="" className="aspect-square w-full object-cover bg-zinc-100" loading="lazy" />
                      <p className="text-[11px] font-bold mt-2 line-clamp-1">{p.name}</p>
                      <p className="text-[11px] font-bold" style={{ color: brandColor }}>₦{p.price.toLocaleString('en-NG')}</p>
                    </div>
                  ))}
                </div>
              </div>
              <p className="text-xs text-white/40 mt-4 leading-relaxed">
                Your shop gets its own link, in your colours, ready to share on WhatsApp and Instagram.
              </p>
            </aside>
          </form>
        )}
      </main>
    </div>
  );
}
