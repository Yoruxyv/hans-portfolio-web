import provenance from '@/content/provenance.json';
import contact from './contact.json';

export const contactEmail = contact.email;
export const emailLink = 'mailto:' + contactEmail;
export const avatar = provenance.profile_avatar;
export const socialLinks = {
  linkedin: 'https://www.linkedin.com/in/hans-valerie',
  instagram: 'https://www.instagram.com/Yoruxyv/',
} as const;
