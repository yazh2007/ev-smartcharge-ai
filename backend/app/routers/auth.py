from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from ..auth import create_access_token, get_current_user, hash_password, verify_password
from ..database import get_db
from ..models import User
from ..schemas import AuthResponse, UserLogin, UserOut, UserRegister
from ..services.notifications import create_user_notification

router = APIRouter(prefix="/api/auth", tags=["Authentication"])


@router.post("/register", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
def register_user(payload: UserRegister, db: Session = Depends(get_db)):
    existing = db.query(User).filter(User.email == payload.email.lower()).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email address already exists.",
        )

    user = User(
        full_name=payload.full_name.strip(),
        email=payload.email.lower().strip(),
        mobile_number=payload.mobile_number.strip(),
        password_hash=hash_password(payload.password),
        city=payload.city.strip(),
        ev_model=payload.ev_model.strip(),
        role="user",
    )
    db.add(user)
    db.flush()

    create_user_notification(
        db=db,
        user_id=user.id,
        notif_type="announcement",
        title="Welcome to EV SmartCharge AI",
        message=f"Welcome {user.full_name}! Your {user.ev_model} profile in {user.city} is ready. Explore nearby chargers, forecast peak demand, and subscribe to slot alerts.",
        channel="in_app",
        delivery_status="sent",
    )
    db.commit()
    db.refresh(user)

    token = create_access_token(user.id, user.role)
    return AuthResponse(access_token=token, user=UserOut.model_validate(user))


@router.post("/login", response_model=AuthResponse)
def login_user(payload: UserLogin, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == payload.email.lower().strip()).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email address or password.",
        )

    token = create_access_token(user.id, user.role)
    return AuthResponse(access_token=token, user=UserOut.model_validate(user))


@router.get("/me", response_model=UserOut)
def get_profile(current_user: User = Depends(get_current_user)):
    return UserOut.model_validate(current_user)


@router.post("/logout")
def logout_user(current_user: User = Depends(get_current_user)):
    return {"message": f"User {current_user.email} logged out successfully."}
