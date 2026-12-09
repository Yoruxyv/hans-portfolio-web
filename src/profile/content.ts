import provenance from '@/content/provenance.json';
import contact from './contact.json';

export const contactEmail = contact.email;
export const emailLink = 'mailto:' + contactEmail;
export const avatar = provenance.profile_avatar;
