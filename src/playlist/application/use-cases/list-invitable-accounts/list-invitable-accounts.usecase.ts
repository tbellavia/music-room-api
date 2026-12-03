import { Inject, Injectable } from '@nestjs/common';
import {
  PLAYLIST_REPOSITORY,
  PlaylistRepository,
} from '../../ports/playlist.repository';
import {
  PARTICIPANT_REPOSITORY,
  ParticipantRepository,
} from '../../ports/participant.repository';
import {
  INVITATION_REPOSITORY,
  InvitationRepository,
} from '../../ports/invitation.repository';
import {
  ACCOUNT_DIRECTORY,
  AccountDirectory,
} from '../../ports/account-directory';
import {
  InvitableAccount,
  ListInvitableAccountsInput,
  ListInvitableAccountsOutput,
} from './list-invitable-accounts.contracts';
import { Playlist } from 'src/playlist/domain/playlist.entity';
import {
  acceptsInvitations,
  canInvite,
} from 'src/playlist/domain/playlist-permissions';
import { PlaylistNotFound } from 'src/playlist/domain/errors/playlist-not-found.error';
import { PlaylistEnded } from 'src/playlist/domain/errors/playlist-ended.error';
import { InvitationNotNeeded } from 'src/playlist/domain/errors/invitation-not-needed.error';
import { InvitationForbidden } from 'src/playlist/domain/errors/invitation-forbidden.error';

// Same checks as InviteParticipantUseCase: every listed account can be
// invited right away, except the ones already invited (isInvited)
@Injectable()
export class ListInvitableAccountsUseCase {
  constructor(
    @Inject(PLAYLIST_REPOSITORY)
    private readonly playlistRepository: PlaylistRepository,
    @Inject(PARTICIPANT_REPOSITORY)
    private readonly participantRepository: ParticipantRepository,
    @Inject(INVITATION_REPOSITORY)
    private readonly invitationRepository: InvitationRepository,
    @Inject(ACCOUNT_DIRECTORY)
    private readonly accountDirectory: AccountDirectory,
  ) { }

  async execute(
    input: ListInvitableAccountsInput,
  ): Promise<ListInvitableAccountsOutput> {
    const playlist = await this.playlistRepository.findById(input.playlistId);
    if (!playlist) {
      throw new PlaylistNotFound();
    }
    if (playlist.hasEnded()) {
      throw new PlaylistEnded();
    }
    if (!acceptsInvitations(playlist)) {
      throw new InvitationNotNeeded();
    }

    const callerParticipant =
      await this.participantRepository.findByPlaylistAndAccount({
        playlistId: playlist.id,
        accountId: input.accountId,
      });
    if (!canInvite(playlist, input.accountId, callerParticipant)) {
      throw new InvitationForbidden();
    }

    const memberIds = await this.memberIds(playlist);
    const invitedIds = await this.invitationRepository.findByPlaylist(input.playlistId)
    // const invitedIds = await this.invitedIds(playlist);
    const accounts = await this.accountDirectory.findActiveByUsernamePrefix(
      input.prefix,
    );

    const invitableAccounts: InvitableAccount[] = accounts
      .filter((account) => !memberIds.has(account.id))
      .map((account) => ({
        id: account.id,
        username: account.username,
        isInvited: invitedIds.find((element) => element.inviteeId === account.id) ? true : false,
        invitedId: invitedIds.find((element) => element.inviteeId === account.id)?.id
      }));

    return {
      accounts: invitableAccounts,
    };
  }

  // The owner and the participants: the caller is one of them
  private async memberIds(playlist: Playlist): Promise<Set<string>> {
    const participants = await this.participantRepository.findByPlaylist(
      playlist.id,
    );

    return new Set([
      playlist.ownerId,
      ...participants.map((participant) => participant.accountId),
    ]);
  }

  // The accounts whose invitation to this playlist is still pending
  private async invitedIds(playlist: Playlist): Promise<Set<string>> {
    const invitations = await this.invitationRepository.findByPlaylist(
      playlist.id,
    );

    return new Set(invitations.map((invitation) => invitation.inviteeId));
  }
}
