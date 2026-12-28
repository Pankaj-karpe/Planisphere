from fastapi import APIRouter, Depends

from app.core.rate_limit import rate_limit
from app.core.security import CurrentUserDep
from app.schemas.user import UserOut

router = APIRouter(dependencies=[Depends(rate_limit("users", 60, 60))])


@router.get("/me", response_model=UserOut)
async def me(user: CurrentUserDep) -> UserOut:
    return UserOut(id=user.id, email=user.email, role=user.role)
