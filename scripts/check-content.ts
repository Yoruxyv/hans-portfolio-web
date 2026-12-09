import '@/contributions/stories';
import '@/profile/editorial';
import { validateProjectMedia } from '@/projects/media';

const files = await validateProjectMedia();
console.log(`Validated authored content and ${files.size} selected screenshots.`);
