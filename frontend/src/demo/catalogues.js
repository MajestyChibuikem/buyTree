// Starter catalogues for the demo. Each photo was checked to show the product it
// is used for. Prices are in naira.

const photo = (id) => `https://images.unsplash.com/${id}?w=900&q=80&auto=format&fit=crop`;

const PHOTOS = {
  bomberJacket: photo('photo-1591047139829-d91aecb6caea'),
  poncho: photo('photo-1434389677669-e08b4cac3105'),
  sageTees: photo('photo-1523381210434-271e8be1f52b'),
  backpack: photo('photo-1553062407-98eeb64c6a62'),
  sunglasses: photo('photo-1572635196237-14b3f281503f'),
  whiteWatch: photo('photo-1523275335684-37898b6baf30'),
  headphones: photo('photo-1505740420928-5e560c06d30e'),
  cameraKit: photo('photo-1468495244123-6c6c332eeece'),
  businessBooks: photo('photo-1512820790803-83ca734da794'),
  novel: photo('photo-1544716278-ca5e3f4abd8c'),
  usedBooks: photo('photo-1546521343-4eb2c01aa44b'),
  cookies: photo('photo-1558961363-fa8fdf82db35'),
  sundae: photo('photo-1551024506-0bccd828d307'),
  makeup: photo('photo-1596462502278-27bfdc403348'),
};

export const CATALOGUES = [
  {
    id: 'fashion',
    label: 'Fashion & accessories',
    blurb: 'Jackets, tees, bags and the finishing touches.',
    cover: PHOTOS.sageTees,
    description: 'Everyday pieces, picked with care and delivered fast.',
    products: [
      { name: 'Rust Bomber Jacket', price: 28000, quantity: 8, category: 'Fashion & Apparel', image: PHOTOS.bomberJacket,
        description: 'Lightweight bomber in a warm rust colour, with a ribbed collar and cuffs. Sizes S to XL.' },
      { name: 'Crochet Fringe Poncho', price: 16500, quantity: 6, category: 'Fashion & Apparel', image: PHOTOS.poncho,
        description: 'Hand-finished open-knit poncho with a fringed hem. One size, cream.' },
      { name: 'Sage Cotton Tee', price: 7500, quantity: 30, category: 'Fashion & Apparel', image: PHOTOS.sageTees,
        description: 'Soft heavyweight cotton tee in sage green. Pre-shrunk, true to size.' },
      { name: 'Navy Everyday Backpack', price: 22000, quantity: 10, category: 'Fashion & Apparel', image: PHOTOS.backpack,
        description: 'Water-resistant backpack with a padded laptop sleeve (fits 15").' },
      { name: 'Classic Black Sunglasses', price: 9000, quantity: 15, category: 'Fashion & Apparel', image: PHOTOS.sunglasses,
        description: 'Polarised lenses with UV400 protection, in a timeless black frame.' },
      { name: 'Minimal White Watch', price: 35000, quantity: 4, category: 'Fashion & Apparel', image: PHOTOS.whiteWatch,
        description: 'Clean round face on a soft silicone strap. Water resistant to 30m.' },
    ],
  },
  {
    id: 'gadgets',
    label: 'Gadgets',
    blurb: 'Headphones, watches and creator gear.',
    cover: PHOTOS.cameraKit,
    description: 'Original gadgets with warranty, delivered across Nigeria.',
    products: [
      { name: 'Wireless Over-Ear Headphones', price: 45000, quantity: 7, category: 'Electronics & Gadgets', image: PHOTOS.headphones,
        description: 'Up to 30 hours of battery, soft memory-foam cups and a built-in mic.' },
      { name: 'Smartwatch (White)', price: 38000, quantity: 5, category: 'Electronics & Gadgets', image: PHOTOS.whiteWatch,
        description: 'Tracks steps, heart rate and sleep. Works with Android and iPhone.' },
      { name: 'Content Creator Camera Kit', price: 285000, quantity: 2, category: 'Electronics & Gadgets', image: PHOTOS.cameraKit,
        description: 'DSLR body with a kit lens, a spare battery and a 64GB card. Fairly used, fully tested.' },
      { name: 'Polarised Sunglasses', price: 9000, quantity: 12, category: 'Electronics & Gadgets', image: PHOTOS.sunglasses,
        description: 'Cut glare on the road and on screens. UV400 lenses.' },
      { name: 'Laptop Backpack', price: 22000, quantity: 9, category: 'Electronics & Gadgets', image: PHOTOS.backpack,
        description: 'Padded 15" laptop compartment, charger pocket and a water-resistant shell.' },
    ],
  },
  {
    id: 'lifestyle',
    label: 'Lifestyle mix',
    blurb: 'Treats, books and beauty: a little of everything.',
    cover: PHOTOS.cookies,
    description: 'Small joys for every day: baked fresh, read slowly, worn proudly.',
    products: [
      { name: 'Chocolate Chip Cookies (Box of 12)', price: 4500, quantity: 40, category: 'Food & Snacks', image: PHOTOS.cookies,
        description: 'Baked fresh every morning. Crisp edges, soft middle, real chocolate.' },
      { name: 'Brownie Sundae Kit', price: 3800, quantity: 25, category: 'Food & Snacks', image: PHOTOS.sundae,
        description: 'Fudgy brownie, vanilla ice cream and salted caramel. Lagos delivery only.' },
      { name: 'Startup Books Bundle (8 titles)', price: 24000, quantity: 5, category: 'Books & Stationery', image: PHOTOS.businessBooks,
        description: 'Eight business and startup classics in good condition.' },
      { name: 'Paperback Novel of the Month', price: 6500, quantity: 14, category: 'Books & Stationery', image: PHOTOS.novel,
        description: 'A new hand-picked novel every month. Ask us about this month\'s pick.' },
      { name: 'Everyday Makeup Kit', price: 18500, quantity: 9, category: 'Beauty & Personal Care', image: PHOTOS.makeup,
        description: 'Brushes, lipstick, mascara and a pressed powder: everything to get started.' },
      { name: 'Classic Black Sunglasses', price: 9000, quantity: 10, category: 'Fashion & Apparel', image: PHOTOS.sunglasses,
        description: 'Polarised lenses with UV400 protection, in a timeless black frame.' },
    ],
  },
];

// Categories a demo shop may use (the same list as the real product form).
export const DEMO_CATEGORIES = [
  'Fashion & Apparel',
  'Electronics & Gadgets',
  'Books & Stationery',
  'Food & Snacks',
  'Beauty & Personal Care',
  'Sports & Fitness',
  'Home & Living',
  'Art & Crafts',
];

export const BRAND_COLOURS = [
  { name: 'Teal', hex: '#056363' },
  { name: 'Forest', hex: '#1F6F43' },
  { name: 'Indigo', hex: '#3730A3' },
  { name: 'Plum', hex: '#7E2B6B' },
  { name: 'Terracotta', hex: '#B4472A' },
  { name: 'Charcoal', hex: '#27272A' },
];
