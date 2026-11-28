import { InMemoryPlaylistRepository } from 'src/playlist/infrastructure/persistence/playlist/in-memory-playlist.repository';
import { InMemoryParticipantRepository } from 'src/playlist/infrastructure/persistence/participant/in-memory-participant.repository';
import { InMemoryInvitationRepository } from 'src/playlist/infrastructure/persistence/invitation/in-memory-invitation.repository';
import { InMemoryAccountDirectory } from 'src/playlist/infrastructure/persistence/account/in-memory-account-directory';
import {
  CreatePlaylistInfos,
  Playlist,
} from 'src/playlist/domain/playlist.entity';
import { PlaylistType } from 'src/playlist/domain/playlist-type.enum';
import { PlaylistLicense } from 'src/playlist/domain/playlist-license.enum';
import { JoinMethod } from 'src/playlist/domain/join-method.enum';
import { Participant } from 'src/playlist/domain/participant.entity';
import { Invitation } from 'src/playlist/domain/invitation.entity';
import { PlaylistNotFound } from 'src/playlist/domain/errors/playlist-not-found.error';
import { PlaylistEnded } from 'src/playlist/domain/errors/playlist-ended.error';
import { InvitationNotNeeded } from 'src/playlist/domain/errors/invitation-not-needed.error';
import { InvitationForbidden } from 'src/playlist/domain/errors/invitation-forbidden.error';
import { InvitationAlreadyExists } from 'src/playlist/domain/errors/invitation-already-exists.error';
import { InviteParticipantUseCase } from '../invite-participant/invite-participant.usecase';
import { ListInvitableAccountsUseCase } from './list-invitable-accounts.usecase';
import { ListInvitableAccountsInput } from './list-invitable-accounts.contracts';

const PLAYLIST_ID = 'playlist-id';
const OWNER_ID = 'owner-id';

const defaultInfos: CreatePlaylistInfos = {
  id: PLAYLIST_ID,
  type: PlaylistType.EDITOR,
  ownerId: OWNER_ID,
  name: 'Projet',
  description: '',
  isPrivate: true,
};

const ownerInput: ListInvitableAccountsInput = {
  playlistId: PLAYLIST_ID,
  accountId: OWNER_ID,
  prefix: null,
};

describe('ListInvitableAccountsUseCase', () => {
  let playlistRepository: InMemoryPlaylistRepository;
  let participantRepository: InMemoryParticipantRepository;
  let invitationRepository: InMemoryInvitationRepository;
  let accountDirectory: InMemoryAccountDirectory;
  let useCase: ListInvitableAccountsUseCase;

  async function givenPlaylist(overrides: Partial<CreatePlaylistInfos> = {}) {
    const playlist = Playlist.create({ ...defaultInfos, ...overrides });
    await playlistRepository.save(playlist);
  }

  async function givenParticipant(accountId: string, hasPrivilege: boolean) {
    const participant = new Participant(
      `${accountId}-participant`,
      PLAYLIST_ID,
      accountId,
      hasPrivilege,
      JoinMethod.INVITATION,
    );
    await participantRepository.save(participant);
  }

  async function givenPendingInvitation(inviteeId: string) {
    const invitation = Invitation.create({
      id: `${inviteeId}-invitation`,
      playlistId: PLAYLIST_ID,
      inviterId: OWNER_ID,
      inviteeId,
    });
    await invitationRepository.save(invitation);
  }

  async function listedIds(input: ListInvitableAccountsInput) {
    const result = await useCase.execute(input);
    return result.accounts.map((account) => account.id);
  }

  beforeEach(() => {
    playlistRepository = new InMemoryPlaylistRepository();
    participantRepository = new InMemoryParticipantRepository();
    invitationRepository = new InMemoryInvitationRepository();
    accountDirectory = new InMemoryAccountDirectory();
    useCase = new ListInvitableAccountsUseCase(
      playlistRepository,
      participantRepository,
      invitationRepository,
      accountDirectory,
    );

    accountDirectory.add({ id: OWNER_ID, username: 'owner' });
    accountDirectory.add({ id: 'charlie-id', username: 'charlie' });
    accountDirectory.add({ id: 'alice-id', username: 'alice' });
    accountDirectory.add({ id: 'bob-id', username: 'bob' });
  });

  describe('which playlists accept invitations', () => {
    it('lists the accounts for a private playlist', async () => {
      await givenPlaylist({ isPrivate: true });

      const result = await useCase.execute(ownerInput);

      expect(result).toEqual({
        accounts: [
          { id: 'alice-id', username: 'alice', isInvited: false },
          { id: 'bob-id', username: 'bob', isInvited: false },
          { id: 'charlie-id', username: 'charlie', isInvited: false },
        ],
      });
    });

    it('lists the accounts for a public playlist with the INVITED_ONLY license', async () => {
      await givenPlaylist({
        isPrivate: false,
        license: PlaylistLicense.INVITED_ONLY,
      });

      const ids = await listedIds(ownerInput);

      expect(ids).toEqual(['alice-id', 'bob-id', 'charlie-id']);
    });

    it('refuses a public playlist with the EVERYONE license', async () => {
      await givenPlaylist({
        isPrivate: false,
        license: PlaylistLicense.EVERYONE,
      });

      await expect(useCase.execute(ownerInput)).rejects.toThrow(
        InvitationNotNeeded,
      );
    });

    it('applies the same rule to a VOTE playlist', async () => {
      await givenPlaylist({
        type: PlaylistType.VOTE,
        isPrivate: false,
        license: PlaylistLicense.EVERYONE,
        latitude: 48.8966,
        longitude: 2.3184,
        address: '96 boulevard Bessières, Paris',
      });

      await expect(useCase.execute(ownerInput)).rejects.toThrow(
        InvitationNotNeeded,
      );
    });
  });

  describe('who is listed', () => {
    it('does not list the owner, even for a privileged participant', async () => {
      await givenPlaylist();
      await givenParticipant('alice-id', true);

      const ids = await listedIds({ ...ownerInput, accountId: 'alice-id' });

      expect(ids).toEqual(['bob-id', 'charlie-id']);
    });

    it('does not list the participants', async () => {
      await givenPlaylist();
      await givenParticipant('bob-id', false);

      const ids = await listedIds(ownerInput);

      expect(ids).toEqual(['alice-id', 'charlie-id']);
    });

    it('lists the accounts that have a pending invitation, marked as invited', async () => {
      await givenPlaylist();
      await givenPendingInvitation('charlie-id');

      const result = await useCase.execute(ownerInput);

      expect(result.accounts).toEqual([
        { id: 'alice-id', username: 'alice', isInvited: false },
        { id: 'bob-id', username: 'bob', isInvited: false },
        { id: 'charlie-id', username: 'charlie', isInvited: true },
      ]);
    });

    it('no longer lists an invited account once it has accepted', async () => {
      await givenPlaylist();
      await givenParticipant('charlie-id', false);

      const ids = await listedIds(ownerInput);

      expect(ids).toEqual(['alice-id', 'bob-id']);
    });

    it('does not list an account whose email is not verified yet', async () => {
      await givenPlaylist();
      accountDirectory.addInactive({ id: 'dave-id', username: 'dave' });

      const ids = await listedIds(ownerInput);

      expect(ids).not.toContain('dave-id');
    });

    it('ignores the invitations to other playlists', async () => {
      await givenPlaylist();
      const otherInvitation = Invitation.create({
        id: 'other-invitation',
        playlistId: 'other-playlist-id',
        inviterId: OWNER_ID,
        inviteeId: 'alice-id',
      });
      await invitationRepository.save(otherInvitation);

      const ids = await listedIds(ownerInput);

      expect(ids).toContain('alice-id');
    });

    it('only lists the usernames starting with the prefix, ignoring the case', async () => {
      await givenPlaylist();
      accountDirectory.add({ id: 'alicia-id', username: 'Alicia' });

      const ids = await listedIds({ ...ownerInput, prefix: 'ALI' });

      expect(ids).toEqual(['alice-id', 'alicia-id']);
    });

    it('returns an empty list when nobody can be invited', async () => {
      await givenPlaylist();

      const ids = await listedIds({ ...ownerInput, prefix: 'zz' });

      expect(ids).toEqual([]);
    });
  });

  describe('who can list', () => {
    it('lets a privileged participant list', async () => {
      await givenPlaylist();
      await givenParticipant('alice-id', true);

      const ids = await listedIds({ ...ownerInput, accountId: 'alice-id' });

      expect(ids).toEqual(['bob-id', 'charlie-id']);
    });

    it('refuses a participant without privilege', async () => {
      await givenPlaylist();
      await givenParticipant('alice-id', false);

      await expect(
        useCase.execute({ ...ownerInput, accountId: 'alice-id' }),
      ).rejects.toThrow(InvitationForbidden);
    });

    it('refuses someone who is not a member', async () => {
      await givenPlaylist();

      await expect(
        useCase.execute({ ...ownerInput, accountId: 'stranger-id' }),
      ).rejects.toThrow(InvitationForbidden);
    });
  });

  it('refuses an unknown playlist', async () => {
    await expect(useCase.execute(ownerInput)).rejects.toThrow(PlaylistNotFound);
  });

  it('refuses an ended playlist', async () => {
    await givenPlaylist({
      beginAt: new Date('1999-12-31'),
      endAt: new Date('2000-01-01'),
    });

    await expect(useCase.execute(ownerInput)).rejects.toThrow(PlaylistEnded);
  });

  it('lists accounts that can be invited right away, unless already invited', async () => {
    await givenPlaylist();
    await givenParticipant('alice-id', false);
    await givenPendingInvitation('bob-id');
    const inviteParticipant = new InviteParticipantUseCase(
      playlistRepository,
      participantRepository,
      invitationRepository,
      accountDirectory,
    );

    const result = await useCase.execute(ownerInput);

    for (const account of result.accounts) {
      const invitation = inviteParticipant.execute({
        playlistId: PLAYLIST_ID,
        inviterId: OWNER_ID,
        inviteeId: account.id,
      });
      if (account.isInvited) {
        await expect(invitation).rejects.toThrow(InvitationAlreadyExists);
      } else {
        await expect(invitation).resolves.toBeDefined();
      }
    }
    expect(result.accounts.map((account) => account.id)).toEqual([
      'bob-id',
      'charlie-id',
    ]);
  });
});
