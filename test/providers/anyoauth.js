'use strict';

const Bell = require('../..');
const Code = require('@hapi/code');
const Hapi = require('@hapi/hapi');
const Hoek = require('@hapi/hoek');
const Lab = require('@hapi/lab');

const Mock = require('../mock');


const { describe, it } = exports.lab = Lab.script();
const expect = Code.expect;


describe('anyoauth', () => {

    it('exposes the AnyOAuth provider settings', () => {

        const provider = Bell.providers.anyoauth();

        expect(provider.protocol).to.equal('oauth2');
        expect(provider.useParamsAuth).to.be.true();
        expect(provider.pkce).to.equal('S256');
        expect(provider.auth).to.equal('https://api.anyoauth.com/authorize');
        expect(provider.token).to.equal('https://api.anyoauth.com/v1/token');
        expect(provider.scope).to.equal([]);
        expect(provider.headers).to.equal({ Accept: 'application/json' });
    });

    it('authenticates with mock', async (flags) => {

        const mock = await Mock.v2(flags);
        const server = Hapi.server({ host: 'localhost', port: 80 });
        await server.register(Bell);

        const custom = Bell.providers.anyoauth();
        Hoek.merge(custom, mock.provider);

        const profile = {
            subject: 'usr_1234567890',
            name: 'Steve Smith',
            username: 'steve',
            email: 'steve@example.com',
            emailVerified: true,
            avatarUrl: 'https://example.com/avatar.png'
        };

        Mock.override('https://api.anyoauth.com/v1/profile', profile);

        server.auth.strategy('custom', 'bell', {
            password: 'cookie_encryption_password_secure',
            isSecure: false,
            clientId: 'anyoauth',
            clientSecret: 'secret',
            provider: custom,
            providerParams: {
                provider: 'github'
            }
        });

        server.route({
            method: '*',
            path: '/login',
            config: {
                auth: 'custom',
                handler: function (request, h) {

                    return request.auth.credentials;
                }
            }
        });

        const res1 = await server.inject('/login');
        const cookie = res1.headers['set-cookie'][0].split(';')[0] + ';';

        const redirect = new URL(res1.headers.location);
        expect(`${redirect.origin}${redirect.pathname}`).to.equal(mock.uri + '/auth');
        expect(redirect.searchParams.get('client_id')).to.equal('anyoauth');
        expect(redirect.searchParams.get('response_type')).to.equal('code');
        expect(redirect.searchParams.get('provider')).to.equal('github');
        expect(redirect.searchParams.get('scope')).to.equal('');
        expect(redirect.searchParams.get('code_challenge')).to.have.length(43);
        expect(redirect.searchParams.get('code_challenge_method')).to.equal('S256');

        const res2 = await mock.server.inject(res1.headers.location);

        const res3 = await server.inject({ url: res2.headers.location, headers: { cookie } });
        expect(res3.result).to.equal({
            provider: 'custom',
            token: '456',
            expiresIn: 3600,
            refreshToken: undefined,
            query: {},
            profile: {
                id: 'usr_1234567890',
                username: 'steve',
                displayName: 'Steve Smith',
                email: 'steve@example.com',
                raw: profile
            }
        });
    });

    it('maps profile display name fallbacks', async () => {

        const provider = Bell.providers.anyoauth();

        const run = async (profile) => {

            const credentials = {};
            await provider.profile(credentials, {}, (uri) => {

                expect(uri).to.equal('https://api.anyoauth.com/v1/profile');
                return profile;
            });

            return credentials.profile;
        };

        expect((await run({ subject: 'usr_1', username: 'jane' })).displayName).to.equal('jane');
        expect((await run({ subject: 'usr_1', email: 'jane@example.com' })).displayName).to.equal('jane@example.com');
        expect((await run({ subject: 'usr_1' })).displayName).to.equal('usr_1');
    });

    it('fails on a missing or invalid subject', async () => {

        const provider = Bell.providers.anyoauth();

        const run = (profile) => {

            return provider.profile({}, {}, () => profile);
        };

        await expect(run({})).to.reject(Error, 'Invalid AnyOAuth profile: missing subject');
        await expect(run({ subject: '' })).to.reject(Error, 'Invalid AnyOAuth profile: missing subject');
        await expect(run({ subject: '   ' })).to.reject(Error, 'Invalid AnyOAuth profile: missing subject');
        await expect(run({ subject: 123 })).to.reject(Error, 'Invalid AnyOAuth profile: missing subject');
    });
});
