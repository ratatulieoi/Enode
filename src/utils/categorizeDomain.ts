import { ServiceCategory } from '../types';

// Domain to category mapping
const domainCategoryMap: Record<string, ServiceCategory> = {
  // Social
  'facebook.com': 'social',
  'twitter.com': 'social',
  'x.com': 'social',
  'instagram.com': 'social',
  'linkedin.com': 'social',
  'pinterest.com': 'social',
  'tiktok.com': 'social',
  'reddit.com': 'social',
  'discord.com': 'social',
  'snapchat.com': 'social',
  'tumblr.com': 'social',
  'threads.net': 'social',
  
  // Shopping
  'amazon.com': 'shopping',
  'ebay.com': 'shopping',
  'etsy.com': 'shopping',
  'shopify.com': 'shopping',
  'aliexpress.com': 'shopping',
  'walmart.com': 'shopping',
  'target.com': 'shopping',
  'bestbuy.com': 'shopping',
  'newegg.com': 'shopping',
  
  // Finance
  'paypal.com': 'finance',
  'stripe.com': 'finance',
  'venmo.com': 'finance',
  'cash.app': 'finance',
  'coinbase.com': 'finance',
  'binance.com': 'finance',
  'kraken.com': 'finance',
  'bankofamerica.com': 'finance',
  'chase.com': 'finance',
  'wellsfargo.com': 'finance',
  'citibank.com': 'finance',
  'americanexpress.com': 'finance',
  'visa.com': 'finance',
  'mastercard.com': 'finance',
  
  // Productivity
  'google.com': 'productivity',
  'gmail.com': 'productivity',
  'outlook.com': 'productivity',
  'office.com': 'productivity',
  'microsoft.com': 'productivity',
  'notion.so': 'productivity',
  'trello.com': 'productivity',
  'asana.com': 'productivity',
  'monday.com': 'productivity',
  'slack.com': 'productivity',
  'zoom.us': 'productivity',
  'dropbox.com': 'productivity',
  'drive.google.com': 'productivity',
  
  // Developer
  'github.com': 'developer',
  'gitlab.com': 'developer',
  'bitbucket.org': 'developer',
  'stackoverflow.com': 'developer',
  'vercel.com': 'developer',
  'netlify.com': 'developer',
  'heroku.com': 'developer',
  'docker.com': 'developer',
  'npmjs.com': 'developer',
  'pypi.org': 'developer',
  'npmjs.org': 'developer',
  
  // Entertainment
  'netflix.com': 'entertainment',
  'youtube.com': 'entertainment',
  'spotify.com': 'entertainment',
  'twitch.tv': 'entertainment',
  'hulu.com': 'entertainment',
  'disneyplus.com': 'entertainment',
  'hbomax.com': 'entertainment',
  'primevideo.com': 'entertainment',
  'apple.com': 'entertainment',
  'music.apple.com': 'entertainment',
  
  // Gaming
  'steamcommunity.com': 'gaming',
  'steampowered.com': 'gaming',
  'epicgames.com': 'gaming',
  'xbox.com': 'gaming',
  'playstation.com': 'gaming',
  'nintendo.com': 'gaming',
  'roblox.com': 'gaming',
  'minecraft.net': 'gaming',
  'discord.gg': 'gaming',
  'battle.net': 'gaming',
  
  // Travel
  'uber.com': 'travel',
  'lyft.com': 'travel',
  'airbnb.com': 'travel',
  'booking.com': 'travel',
  'expedia.com': 'travel',
  'tripadvisor.com': 'travel',
  'delta.com': 'travel',
  'united.com': 'travel',
  'americanairlines.com': 'travel',
  
  // Education
  'coursera.org': 'education',
  'udemy.com': 'education',
  'khanacademy.org': 'education',
  'edx.org': 'education',
  'udacity.com': 'education',
  'skillshare.com': 'education',
  'linkedin.com/learning': 'education',
  
  // Health
  'myfitnesspal.com': 'health',
  'strava.com': 'health',
  'fitbit.com': 'health',
  'apple.com/health': 'health',
  'peloton.com': 'health',
  
  // News
  'medium.com': 'news',
  'substack.com': 'news',
  'nytimes.com': 'news',
  'washingtonpost.com': 'news',
  'bbc.com': 'news',
  'cnn.com': 'news',
  'theguardian.com': 'news',
};

// Keyword patterns for fallback categorization
const categoryPatterns: { category: ServiceCategory; patterns: string[] }[] = [
  { category: 'social', patterns: ['social', 'connect', 'friend', 'follow', 'share', 'profile'] },
  { category: 'shopping', patterns: ['shop', 'store', 'buy', 'purchase', 'order', 'cart', 'checkout', 'shipping'] },
  { category: 'finance', patterns: ['bank', 'pay', 'money', 'card', 'credit', 'debit', 'transfer', 'wallet', 'crypto', 'bitcoin', 'invest'] },
  { category: 'developer', patterns: ['dev', 'code', 'git', 'api', 'programming', 'software', 'tech', 'cloud'] },
  { category: 'gaming', patterns: ['game', 'play', 'steam', 'xbox', 'playstation', 'nintendo'] },
  { category: 'entertainment', patterns: ['watch', 'stream', 'video', 'movie', 'show', 'music', 'listen'] },
  { category: 'travel', patterns: ['travel', 'trip', 'flight', 'hotel', 'booking', 'airline', 'uber', 'lyft'] },
  { category: 'health', patterns: ['health', 'fitness', 'gym', 'workout', 'diet', 'medical'] },
  { category: 'education', patterns: ['learn', 'course', 'class', 'education', 'school', 'university', 'study'] },
  { category: 'news', patterns: ['news', 'blog', 'article', 'media', 'journal'] },
  { category: 'productivity', patterns: ['mail', 'email', 'calendar', 'task', 'work', 'office', 'doc'] },
];

export function categorizeDomain(domain: string): ServiceCategory {
  // Direct match
  if (domainCategoryMap[domain]) {
    return domainCategoryMap[domain];
  }
  
  // Check for subdomain matches (e.g., mail.google.com -> google.com)
  const parts = domain.split('.');
  if (parts.length > 2) {
    const baseDomain = parts.slice(-2).join('.');
    if (domainCategoryMap[baseDomain]) {
      return domainCategoryMap[baseDomain];
    }
  }
  
  // Keyword matching fallback
  const domainLower = domain.toLowerCase();
  for (const { category, patterns } of categoryPatterns) {
    for (const pattern of patterns) {
      if (domainLower.includes(pattern)) {
        return category;
      }
    }
  }
  
  return 'other';
}
