import { FriendsScreen as CoreFriendsScreen } from '@microwavedev/backpack-game-core/vue/pages';
import { createMushroomGameApiClient } from '../api.js';
import { awaitingResponse, isPendingChallenge } from '../composables/useSocial.js';
import { buildFriendInviteLink, shareTelegramText } from '../helpers/telegram-links.js';

async function copyText(text) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }

  const el = document.createElement('textarea');
  el.value = text;
  document.body.appendChild(el);
  el.select();
  document.execCommand('copy');
  document.body.removeChild(el);
}

export const FriendsScreen = {
  name: 'FriendsScreen',
  components: { CoreFriendsScreen },
  props: ['state', 't', 'busy', 'canChallenge', 'inbox'],
  emits: ['add-friend', 'challenge-friend', 'accept-challenge', 'decline-challenge'],
  data: () => ({ directInbox: null, timer: null }),
  mounted() {
    // FieldCommunity already refreshes its own inbox.
    if (!this.inbox) this.refreshInvitations();
  },
  beforeUnmount() {
    clearTimeout(this.timer);
    this.disposed = true;
  },
  computed: {
    profile() {
      return this.state.bootstrap?.player || {};
    },
    friends() {
      return this.state.friends || [];
    },
    challenge() {
      return this.state.challenge?.status === 'pending' ? this.state.challenge : null;
    },
    labels() {
      return {
        friends: this.t.friends,
        friendCode: this.t.friendCode,
        friendCodeCopied: this.t.friendCodeCopied,
        copyFriendCode: this.t.copyFriendCode,
        shareFriendInvite: this.t.shareFriendInvite,
        friendInviteText: this.t.friendInviteText,
        addFriend: this.t.addFriend,
        roster: this.t.roster,
        createChallenge: this.t.createChallenge,
        noFriendsYet: this.t.noFriendsYet,
        challengeSection: this.t.challengeSection,
        acceptChallenge: this.t.acceptChallenge,
        declineChallenge: this.t.declineChallenge,
        challengeStatuses: {
          pending: this.t.challengeStatus_pending,
          accepted: this.t.challengeStatus_accepted,
          declined: this.t.challengeStatus_declined,
          completed: this.t.challengeStatus_completed
        }
      };
    }
  },
  methods: {
    canInvite(friend) {
      if (this.canChallenge) return this.canChallenge(friend);
      return this.directInbox && !this.directInbox.active && !awaitingResponse(this.state, friend.id) &&
        !this.directInbox.invitations.some(item => item.opponentId === friend.id);
    },
    async refreshInvitations() {
      const { sessionKey, challenge, challengeSent } = this.state;
      try {
        const inbox = await createMushroomGameApiClient(sessionKey).getRoute('friendChallenges');
        if (this.disposed || this.state.sessionKey !== sessionKey || this.state.challengeRequest) return;
        this.directInbox = inbox;
        const closed = item => !isPendingChallenge(item) || !inbox.invitations.some(i => i.id === item.id);
        if (challenge && challenge === this.state.challenge && closed(challenge)) this.state.challenge = null;
        if (challengeSent && challengeSent === this.state.challengeSent && closed(challengeSent)) this.state.challengeSent = null;
      } catch {
        // Keep the last snapshot. Sends also recheck the inbox before posting.
      } finally {
        if (!this.disposed) this.timer = setTimeout(() => this.refreshInvitations(), 8000);
      }
    },
    buildInviteLink(profile) {
      return buildFriendInviteLink({
        friendCode: profile.friendCode,
        botUsername: this.state.appConfig?.botUsername
      });
    },
    copyText,
    shareInvite(payload) {
      return shareTelegramText(payload);
    }
  },
  template: `
    <p v-if="!inbox && state.challengeSent" class="panel" role="status">{{ t.fieldSent }}</p>
    <div v-if="!inbox && state.challengeRetryRunId" class="panel">
      <p role="alert">{{ t.fieldLoadFailed }}</p>
      <button class="primary" @click="$emit('accept-challenge')">{{ t.resumeRun }}</button>
    </div>
    <core-friends-screen :busy="busy || Boolean(state.challengeRetryRunId)" :can-challenge="canInvite"
      :profile="profile"
      :friends="friends"
      :challenge="inbox ? null : challenge"
      :labels="labels"
      :build-invite-link="buildInviteLink"
      :copy-text="copyText"
      :share-invite="shareInvite"
      @add-friend="$emit('add-friend', $event)"
      @challenge-friend="$emit('challenge-friend', $event)"
      @accept-challenge="$emit('accept-challenge')"
      @decline-challenge="$emit('decline-challenge')"
    />
  `
};
