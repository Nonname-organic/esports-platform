from fastapi import APIRouter

from app.api.v1 import (
    activity, admin, analytics, auth, bot, discord, home, inquiries, lfp, lft, matches, memberships, notifications, participants, players, rosters,
    rankings, riot, scout, search, seasons, stats, tags, teams, tournament_staff, tournaments, upload,
)

api_router = APIRouter(prefix="/api/v1")

api_router.include_router(auth.router)
api_router.include_router(tournaments.router)
api_router.include_router(matches.router)
api_router.include_router(rankings.router)
api_router.include_router(analytics.router)
api_router.include_router(admin.router)
api_router.include_router(teams.router)
api_router.include_router(memberships.router)
api_router.include_router(rosters.router)
api_router.include_router(tournament_staff.router)
api_router.include_router(participants.router)
api_router.include_router(players.router)
api_router.include_router(upload.router)
api_router.include_router(scout.router)
api_router.include_router(search.router)
api_router.include_router(tags.router)
api_router.include_router(lfp.router)
api_router.include_router(lft.router)
api_router.include_router(notifications.router)
api_router.include_router(discord.router)
api_router.include_router(riot.router)
api_router.include_router(bot.router)
api_router.include_router(stats.router)
api_router.include_router(activity.router)
api_router.include_router(seasons.router)
api_router.include_router(home.router)
api_router.include_router(inquiries.router)
