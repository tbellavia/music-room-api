import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Response } from 'express';
import { EmailAlreadyExists } from 'src/identity/domain/errors/email-already-exists.error';
import { UsernameAlreadyExists } from 'src/identity/domain/errors/username-already-exists.error';
import { AccountNotFound } from 'src/identity/domain/errors/account-not-found.error';
import { Unauthorized } from 'src/identity/domain/errors/unauthorized.error';
import { AccountDeleted } from 'src/identity/domain/errors/account-deleted.error';
import { AlreadyParticipant } from 'src/playlist/domain/errors/already-participant.error';
import { OutsidePlaylistZone } from 'src/playlist/domain/errors/outside-playlist-zone.error';
import { PlaylistEnded } from 'src/playlist/domain/errors/playlist-ended.error';
import { PlaylistEndInPast } from 'src/playlist/domain/errors/playlist-end-in-past.error';
import { PlaylistNotStarted } from 'src/playlist/domain/errors/playlist-not-started.error';
import { PlaylistNotFound } from 'src/playlist/domain/errors/playlist-not-found.error';
import { PrivatePlaylist } from 'src/playlist/domain/errors/private-playlist.error';
import { InvalidPlaylistPeriod } from 'src/playlist/domain/errors/invalid-playlist-period.error';
import { PlaylistAlreadyExists } from 'src/playlist/domain/errors/playlist-already-exists.error';
import { InvitationForbidden } from 'src/playlist/domain/errors/invitation-forbidden.error';
import { InvitationNotNeeded } from 'src/playlist/domain/errors/invitation-not-needed.error';
import { NotPlaylistOwner } from 'src/playlist/domain/errors/not-playlist-owner.error';
import { NotPlaylistMember } from 'src/playlist/domain/errors/not-playlist-member.error';
import { InviteeNotFound } from 'src/playlist/domain/errors/invitee-not-found.error';
import { InvitationNotFound } from 'src/playlist/domain/errors/invitation-not-found.error';
import { ParticipantNotFound } from 'src/playlist/domain/errors/participant-not-found.error';
import { InvitationAlreadyExists } from 'src/playlist/domain/errors/invitation-already-exists.error';
import { NotAVotePlaylist } from 'src/playlist/domain/errors/not-a-vote-playlist.error';
import { TrackActionForbidden } from 'src/playlist/domain/errors/track-action-forbidden.error';
import { TrackDeleteForbidden } from 'src/playlist/domain/errors/track-delete-forbidden.error';
import { MusicNotFound } from 'src/playlist/domain/errors/music-not-found.error';
import { TrackNotFound } from 'src/playlist/domain/errors/track-not-found.error';
import { VoteNotFound } from 'src/playlist/domain/errors/vote-not-found.error';
import { TrackAlreadyInPlaylist } from 'src/playlist/domain/errors/track-already-in-playlist.error';
import { AlreadyVoted } from 'src/playlist/domain/errors/already-voted.error';
import { TrackAlreadyPlayed } from 'src/playlist/domain/errors/track-already-played.error';
import { TrackVersionConflict } from 'src/playlist/domain/errors/track-version-conflict.error';
import { PlaylistFull } from 'src/playlist/domain/errors/playlist-full.error';
import { NotAnEditorPlaylist } from 'src/playlist/domain/errors/not-an-editor-playlist.error';
import { InvalidMove } from 'src/playlist/domain/errors/invalid-move.error';
import { LocationNotAllowed } from 'src/playlist/domain/errors/location-not-allowed.error';
import { LocationRequired } from 'src/playlist/domain/errors/location-required.error';
import {
  OTP_RESEND_COOLDOWN_SECONDS,
  PLAYLIST_MAX_TRACKS,
  PLAYLIST_ZONE_RADIUS_METERS,
} from 'src/shared/constants';
import { FriendshipAlreadyExists } from 'src/social/domain/errors/friendship-already-exists.error';
import { FriendshipRequestAlreadyExists } from 'src/social/domain/errors/friendship-request-already-exists.error';
import { FriendshipRequestNotFound } from 'src/social/domain/errors/friendship-request-not-found.error';
import { SelfFriendshipRequestError } from 'src/social/domain/errors/self-friendship-request.error';
import { SelfFriendshipError } from 'src/social/domain/errors/self-friendship.error';
import { UnknownFriendshipRequest } from 'src/social/domain/errors/unknown-friendship-request';
import { FriendshipReceiverNotFound } from 'src/social/domain/errors/friendship-receiver-not-found.error';
import { RequestValidationFailed } from 'src/interface/http/validation/request-validation-failed.error';
import { InvalidJsonBody } from 'src/interface/http/errors/invalid-json-body.error';
import { RequestBodyTooLarge } from 'src/interface/http/errors/request-body-too-large.error';
import { ERROR_CODE_LOCAL } from 'src/interface/http/middleware/request-logger.middleware';
import { AccountNotActive } from 'src/identity/domain/errors/account-not-active.error';
import { AccountAlreadyActive } from 'src/identity/domain/errors/account-already-active.error';
import { InvalidOTP } from 'src/identity/domain/errors/invalid-otp.error';
import { TooManyOtpAttempts } from 'src/identity/domain/errors/too-many-otp-attempts.error';
import { OtpResendTooSoon } from 'src/identity/domain/errors/otp-resend-too-soon.error';
import { VerificationEmailNotSent } from 'src/identity/domain/errors/verification-email-not-sent.error';
import { InvalidGoogleToken } from 'src/identity/domain/errors/invalid-google-token.error';

type ErrorResponse = {
  status: number;
  error: string;
  message: string;
};

// Every domain error must be registered here, otherwise it ends up as a 500
const DOMAIN_ERRORS = new Map<unknown, ErrorResponse>([
  // request body, see translateRequestBodyError
  [
    InvalidJsonBody,
    {
      status: 400,
      error: 'INVALID_JSON',
      message: 'The request body is not valid JSON',
    },
  ],
  [
    RequestBodyTooLarge,
    {
      status: 413,
      error: 'PAYLOAD_TOO_LARGE',
      message: 'The request body is too large',
    },
  ],
  // identity
  [
    EmailAlreadyExists,
    {
      status: 409,
      error: 'EMAIL_ALREADY_EXISTS',
      message: 'This email is already used',
    },
  ],
  [
    UsernameAlreadyExists,
    {
      status: 409,
      error: 'USERNAME_ALREADY_EXISTS',
      message: 'This username is already taken',
    },
  ],
  // Same response for both, so login does not reveal which usernames exist
  [
    AccountNotFound,
    {
      status: 401,
      error: 'INVALID_CREDENTIALS',
      message: 'Invalid credentials',
    },
  ],
  [
    Unauthorized,
    {
      status: 401,
      error: 'INVALID_CREDENTIALS',
      message: 'Invalid credentials',
    },
  ],
  // Same response as a token the guard refuses: the client signs in again
  [
    AccountDeleted,
    {
      status: 401,
      error: 'UNAUTHORIZED',
      message: 'The account of this token no longer exists',
    },
  ],
  [
    AccountNotActive,
    {
      status: 403,
      error: 'ACCOUNT_NOT_ACTIVE',
      message: 'Account is not active, verify it with the code you received',
    },
  ],
  [
    AccountAlreadyActive,
    {
      status: 409,
      error: 'ACCOUNT_ALREADY_ACTIVE',
      message: 'Account is already active',
    },
  ],
  [
    InvalidOTP,
    {
      status: 401,
      error: 'INVALID_OTP',
      message: 'Invalid or expired code',
    },
  ],
  [
    TooManyOtpAttempts,
    {
      status: 429,
      error: 'TOO_MANY_OTP_ATTEMPTS',
      message: 'Too many wrong codes, request a new one',
    },
  ],
  [
    OtpResendTooSoon,
    {
      status: 429,
      error: 'OTP_RESEND_TOO_SOON',
      message: `Wait ${OTP_RESEND_COOLDOWN_SECONDS} seconds between two codes`,
    },
  ],
  [
    InvalidGoogleToken,
    {
      status: 401,
      error: 'INVALID_GOOGLE_TOKEN',
      message: 'Invalid or expired Google token',
    },
  ],
  // The account is saved before the email is sent: only the email is missing
  [
    VerificationEmailNotSent,
    {
      status: 503,
      error: 'VERIFICATION_EMAIL_NOT_SENT',
      message: 'Verification email could not be sent, request a new code',
    },
  ],
  // social
  [
    FriendshipAlreadyExists,
    {
      status: 409,
      error: 'FRIENDSHIP_ALREADY_EXISTS',
      message: 'Friendship already exists',
    },
  ],
  [
    FriendshipRequestAlreadyExists,
    {
      status: 409,
      error: 'FRIENDSHIP_REQUEST_ALREADY_EXISTS',
      message: 'Friendship request already exists',
    },
  ],
  [
    FriendshipRequestNotFound,
    {
      status: 404,
      error: 'FRIENDSHIP_REQUEST_NOT_FOUND',
      message: 'Friendship request not found',
    },
  ],
  [
    UnknownFriendshipRequest,
    {
      status: 404,
      error: 'FRIENDSHIP_REQUEST_NOT_FOUND',
      message: 'Friendship request not found',
    },
  ],
  [
    FriendshipReceiverNotFound,
    {
      status: 404,
      error: 'RECEIVER_NOT_FOUND',
      message: 'The account to befriend does not exist',
    },
  ],
  [
    SelfFriendshipRequestError,
    {
      status: 400,
      error: 'SELF_FRIENDSHIP',
      message: 'Cannot befriend yourself',
    },
  ],
  [
    SelfFriendshipError,
    {
      status: 400,
      error: 'SELF_FRIENDSHIP',
      message: 'Cannot befriend yourself',
    },
  ],
  // playlist
  [
    PlaylistAlreadyExists,
    {
      status: 409,
      error: 'PLAYLIST_ALREADY_EXISTS',
      message: 'You already own a playlist with this name',
    },
  ],
  [
    InvalidPlaylistPeriod,
    {
      status: 400,
      error: 'INVALID_PLAYLIST_PERIOD',
      message: 'Playlist end must be after its beginning',
    },
  ],
  // An EDITOR playlist is a remote collaboration: it has no location
  [
    LocationNotAllowed,
    {
      status: 400,
      error: 'LOCATION_NOT_ALLOWED',
      message:
        'An EDITOR playlist has no location: do not send latitude and longitude',
    },
  ],
  // Normally caught by the validation first (LATITUDE_INVALID, LONGITUDE_INVALID)
  [
    LocationRequired,
    {
      status: 400,
      error: 'LOCATION_REQUIRED',
      message: 'A VOTE playlist needs a latitude and a longitude',
    },
  ],
  [
    PlaylistEndInPast,
    {
      status: 400,
      error: 'PLAYLIST_END_IN_PAST',
      message: 'Playlist end must be in the future',
    },
  ],
  [
    PlaylistNotFound,
    { status: 404, error: 'PLAYLIST_NOT_FOUND', message: 'Playlist not found' },
  ],
  [
    PrivatePlaylist,
    {
      status: 403,
      error: 'PRIVATE_PLAYLIST',
      message: 'This playlist is private, an invitation is required',
    },
  ],
  [
    PlaylistEnded,
    {
      status: 410,
      error: 'PLAYLIST_ENDED',
      message: 'This playlist has ended',
    },
  ],
  [
    PlaylistNotStarted,
    {
      status: 403,
      error: 'PLAYLIST_NOT_STARTED',
      message: 'This playlist has not started yet',
    },
  ],
  [
    AlreadyParticipant,
    {
      status: 409,
      error: 'ALREADY_PARTICIPANT',
      message: 'You are already a member of this playlist',
    },
  ],
  [
    OutsidePlaylistZone,
    {
      status: 403,
      error: 'OUTSIDE_PLAYLIST_ZONE',
      message: `You must be within ${PLAYLIST_ZONE_RADIUS_METERS} m of the playlist`,
    },
  ],
  [
    InvitationNotNeeded,
    {
      status: 409,
      error: 'INVITATION_NOT_NEEDED',
      message: 'Anyone can join this public playlist: no invitation needed',
    },
  ],
  [
    InvitationForbidden,
    {
      status: 403,
      error: 'INVITATION_FORBIDDEN',
      message: 'Only the owner and privileged participants can invite',
    },
  ],
  [
    NotPlaylistOwner,
    {
      status: 403,
      error: 'NOT_PLAYLIST_OWNER',
      message: 'Only the owner of the playlist can do this',
    },
  ],
  [
    NotPlaylistMember,
    {
      status: 403,
      error: 'NOT_PLAYLIST_MEMBER',
      message: 'You are not a member of this playlist',
    },
  ],
  [
    InviteeNotFound,
    { status: 404, error: 'ACCOUNT_NOT_FOUND', message: 'Account not found' },
  ],
  [
    InvitationNotFound,
    {
      status: 404,
      error: 'INVITATION_NOT_FOUND',
      message: 'Invitation not found',
    },
  ],
  [
    ParticipantNotFound,
    {
      status: 404,
      error: 'PARTICIPANT_NOT_FOUND',
      message: 'Participant not found',
    },
  ],
  [
    InvitationAlreadyExists,
    {
      status: 409,
      error: 'INVITATION_ALREADY_EXISTS',
      message: 'This account already has a pending invitation',
    },
  ],
  // tracks
  [
    NotAVotePlaylist,
    {
      status: 400,
      error: 'NOT_A_VOTE_PLAYLIST',
      message: 'This action is only available on vote playlists',
    },
  ],
  [
    TrackActionForbidden,
    {
      status: 403,
      error: 'TRACK_ACTION_FORBIDDEN',
      message: 'Only invited participants can do this on this playlist',
    },
  ],
  [
    TrackDeleteForbidden,
    {
      status: 403,
      error: 'TRACK_DELETE_FORBIDDEN',
      message: 'Only the owner and privileged participants can delete tracks',
    },
  ],
  [
    MusicNotFound,
    { status: 404, error: 'MUSIC_NOT_FOUND', message: 'Unknown YouTube video' },
  ],
  [
    TrackNotFound,
    { status: 404, error: 'TRACK_NOT_FOUND', message: 'Track not found' },
  ],
  [
    VoteNotFound,
    {
      status: 404,
      error: 'VOTE_NOT_FOUND',
      message: 'You did not vote for this track',
    },
  ],
  [
    TrackAlreadyInPlaylist,
    {
      status: 409,
      error: 'TRACK_ALREADY_IN_PLAYLIST',
      message: 'This music is already waiting in the playlist',
    },
  ],
  [
    AlreadyVoted,
    {
      status: 409,
      error: 'ALREADY_VOTED',
      message: 'You already voted for this track',
    },
  ],
  [
    TrackAlreadyPlayed,
    {
      status: 409,
      error: 'TRACK_ALREADY_PLAYED',
      message: 'This track has already been played',
    },
  ],
  [
    NotAnEditorPlaylist,
    {
      status: 400,
      error: 'NOT_AN_EDITOR_PLAYLIST',
      message: 'This action is only available on editor playlists',
    },
  ],
  [
    InvalidMove,
    {
      status: 400,
      error: 'INVALID_MOVE',
      message: 'A track cannot be placed after itself',
    },
  ],
  [
    TrackVersionConflict,
    {
      status: 409,
      error: 'TRACK_VERSION_CONFLICT',
      message: 'This track has been moved in the meantime, reload the playlist',
    },
  ],
  [
    PlaylistFull,
    {
      status: 409,
      error: 'PLAYLIST_FULL',
      message: `A playlist cannot hold more than ${PLAYLIST_MAX_TRACKS} tracks`,
    },
  ],
]);

// Every error leaves the API with this same shape
function errorResponse(exception: unknown): ErrorResponse {
  const domainError = DOMAIN_ERRORS.get(
    exception instanceof Error ? exception.constructor : undefined,
  );
  if (domainError) {
    return domainError;
  }

  // The code and message of the first broken constraint, see createValidationPipe
  if (exception instanceof RequestValidationFailed) {
    return {
      status: 400,
      error: exception.code,
      message: exception.message,
    };
  }

  // Nest exceptions (guard, unknown route...) already carry their status
  if (exception instanceof HttpException) {
    const status = exception.getStatus();
    const statusName: string | undefined = HttpStatus[status];
    return {
      status,
      error: statusName ?? 'HTTP_ERROR',
      message: exception.message,
    };
  }

  return {
    status: 500,
    error: 'INTERNAL_SERVER_ERROR',
    message: 'Internal server error',
  };
}

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  logger: Logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const res: Response = ctx.getResponse();

    const response = errorResponse(exception);
    if (response.status === 500) {
      this.logger.error(exception);
    }
    // Read by the request logger, which writes the line once the response is sent
    res.locals[ERROR_CODE_LOCAL] = response.error;

    return res.status(response.status).json(response);
  }
}
