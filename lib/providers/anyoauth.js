'use strict';


exports = module.exports = function (options) {

    return {
        protocol: 'oauth2',
        useParamsAuth: true,
        pkce: 'S256',
        auth: 'https://api.anyoauth.com/authorize',
        token: 'https://api.anyoauth.com/v1/token',
        headers: {
            Accept: 'application/json'
        },
        scope: [],
        profile: async function (credentials, params, get) {

            const profile = await get('https://api.anyoauth.com/v1/profile');

            if (typeof profile.subject !== 'string' ||
                !profile.subject.trim()) {

                throw new Error('Invalid AnyOAuth profile: missing subject');
            }

            credentials.profile = {
                id: profile.subject,
                username: profile.username,
                displayName: profile.name ?? profile.username ?? profile.email ?? profile.subject,
                email: profile.email,
                raw: profile
            };
        }
    };
};
