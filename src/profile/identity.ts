export const givenName = 'Hans';
export const familyName = 'Valerie';
export const profileName = `${givenName} ${familyName}`;

export const githubAccount = { login: 'Yoruxyv', id: 224712928 } as const;
export const githubProfileUrl = `https://github.com/${githubAccount.login}`;
