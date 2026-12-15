// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import '@/contributions/stories';
import '@/profile/editorial';
import { validateProjectMedia } from '@/projects/media';

const files = await validateProjectMedia();
console.log(`Validated authored content and ${files.size} selected screenshots.`);
