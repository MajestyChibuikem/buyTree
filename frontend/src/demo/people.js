// Made-up customers for the demo. Emails use example.com, which can never receive mail.

const FIRST_NAMES = [
  'Tolu', 'Chiamaka', 'Emeka', 'Aisha', 'Ifeanyi', 'Funke', 'Bola', 'Ngozi', 'Kelechi', 'Zainab',
  'Tunde', 'Amaka', 'Segun', 'Hauwa', 'Chidi', 'Yetunde', 'Obinna', 'Fatima', 'Kunle', 'Adaeze',
];

const LAST_NAMES = [
  'Adebayo', 'Okafor', 'Nwosu', 'Bello', 'Eze', 'Ogunleye', 'Ibrahim', 'Okeke', 'Balogun', 'Umeh',
  'Lawal', 'Chukwu', 'Adeyemi', 'Musa', 'Onyeka', 'Afolabi',
];

const PLACES = [
  { street: '14 Admiralty Way', area: 'Lekki Phase 1', city: 'Lagos' },
  { street: '7 Allen Avenue', area: 'Ikeja', city: 'Lagos' },
  { street: '22 Herbert Macaulay Way', area: 'Yaba', city: 'Lagos' },
  { street: '5 Adeola Odeku Street', area: 'Victoria Island', city: 'Lagos' },
  { street: '31 Aminu Kano Crescent', area: 'Wuse 2', city: 'Abuja' },
  { street: '9 Gana Street', area: 'Maitama', city: 'Abuja' },
  { street: '18 Aba Road', area: 'GRA Phase 2', city: 'Port Harcourt' },
  { street: '4 Ring Road', area: 'Challenge', city: 'Ibadan' },
  { street: '12 Ogui Road', area: 'Ogui', city: 'Enugu' },
  { street: '27 Murtala Mohammed Way', area: 'Sabon Gari', city: 'Kano' },
];

const pick = (list) => list[Math.floor(Math.random() * list.length)];
const digits = (n) => Array.from({ length: n }, () => Math.floor(Math.random() * 10)).join('');

export function randomCustomer() {
  const first = pick(FIRST_NAMES);
  const last = pick(LAST_NAMES);
  const place = pick(PLACES);
  return {
    first_name: first,
    last_name: last,
    email: `${first}.${last}${Math.floor(Math.random() * 90) + 10}@example.com`.toLowerCase(),
    phone: `${pick(['0803', '0806', '0813', '0816', '0703', '0706', '0810', '0905'])}${digits(7)}`,
    address: `${place.street}, ${place.area}, ${place.city}`,
    area: `${place.area}, ${place.city}`,
    // Most of a small shop's buyers check out as guests.
    is_guest: Math.random() < 0.7,
  };
}

const REVIEWS = {
  5: [
    ['Exactly as pictured', 'Arrived well packaged and quicker than I expected. Will buy again.'],
    ['Love it', 'Quality is great for the price. The seller kept me updated the whole way.'],
    ['Perfect', 'Ordered on Monday, got it on Tuesday. No stress at all.'],
  ],
  4: [
    ['Good buy', 'Really nice. Delivery took a day longer than I hoped, but the seller communicated well.'],
    ['Happy with it', 'Good quality. Packaging could be a bit better.'],
  ],
};

export function randomReview() {
  const rating = Math.random() < 0.7 ? 5 : 4;
  const [title, comment] = pick(REVIEWS[rating]);
  return { rating, title, comment };
}
