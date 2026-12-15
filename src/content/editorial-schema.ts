// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { z } from 'zod';

export const text = z.string().min(1).regex(/\S/, 'Enter non-blank text.');
export const publicLink = z.url({ protocol: /^https$/ }).refine((value) => {
  const url = URL.parse(value);
  return url && !url.username && !url.password;
}, 'Use a credential-free HTTPS link.');
