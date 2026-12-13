use laravel::auth::{Access, Authenticatable, RememberToken, policy};
use laravel::hash::PasswordHash;
use laravel::mail::Address;
use laravel::model::{Faker, IntoCreate, create, factory, model};
use laravel::prelude::*;
use laravel::time::Timestamp;
use serde::{Deserialize, Serialize};

#[model]
#[derive(Authenticatable)]
pub struct User {
    pub id: u64,
    pub name: String,
    pub email: String,
    pub email_verified_at: Option<Timestamp>,
    #[serde(skip)]
    pub password: PasswordHash,
    #[serde(skip)]
    pub remember_token: Option<RememberToken>,
    #[default]
    pub role: Role,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

impl User {
    pub fn is_admin(&self) -> bool {
        self.role == Role::Admin
    }

    /// Design mode: arranging blocks and styling them. Authors work in content mode instead.
    pub fn can_design(&self) -> bool {
        matches!(self.role, Role::Admin | Role::Editor)
    }
}

impl From<&User> for Address {
    fn from(user: &User) -> Self {
        Address::new(&user.email).with_name(&user.name)
    }
}

/// What a user may do across the CMS, from most to least privileged.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum Role {
    Admin,
    Editor,
    Author,
    Viewer,
}

impl Role {
    pub const ALL: [Role; 4] = [Role::Admin, Role::Editor, Role::Author, Role::Viewer];

    pub fn as_str(self) -> &'static str {
        match self {
            Role::Admin => "admin",
            Role::Editor => "editor",
            Role::Author => "author",
            Role::Viewer => "viewer",
        }
    }

    pub fn from_name(name: &str) -> Option<Role> {
        Role::ALL.into_iter().find(|role| role.as_str() == name)
    }
}

pub struct UserPolicy;

#[policy]
impl UserPolicy {
    pub fn view_any(user: &User) -> bool {
        user.is_admin()
    }

    pub fn create(user: &User) -> bool {
        user.is_admin()
    }

    pub fn update(user: &User, _target: &User) -> bool {
        user.is_admin()
    }

    /// Admins can't change their own role, so the site always keeps at least one admin.
    pub fn change_role(user: &User, target: &User) -> Access {
        if !user.is_admin() {
            return Access::deny("Only administrators can change roles.");
        }

        if user.id == target.id {
            return Access::deny("You can't change your own role.");
        }

        Access::allow()
    }

    pub fn delete(user: &User, target: &User) -> Access {
        if !user.is_admin() {
            return Access::deny("Only administrators can remove users.");
        }

        if user.id == target.id {
            return Access::deny("You can't remove your own account.");
        }

        Access::allow()
    }
}

#[factory(User)]
pub struct UserFactory;

impl UserFactory {
    fn definition(fake: &mut Faker) -> impl IntoCreate<User> {
        create!(User {
            name: fake.name(),
            email: fake.unique().email(),
            email_verified_at: laravel::now(),
            password: "password",
        })
    }

    pub fn unverified(self) -> Self {
        self.state(|user, _| user.email_verified_at(None::<Timestamp>))
    }

    pub fn role(self, role: Role) -> Self {
        self.state(move |user, _| user.role(role))
    }

    pub fn admin(self) -> Self {
        self.role(Role::Admin)
    }
}
