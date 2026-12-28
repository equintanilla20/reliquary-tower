const AVATAR_CARD_FIELDS = /* GraphQL */ `
  avatarCard {
    cardId
    cardName
    flavorName
    cardType
    cardSet
    cardSetName
    collectorNumber
    artist
    artCropUri
  }
`;

export const ME_QUERY = /* GraphQL */ `
  query Me {
    me {
      id
      username
      email
      role
      ${AVATAR_CARD_FIELDS}
    }
  }
`;

export const LOGIN_MUTATION = /* GraphQL */ `
  mutation Login($input: LoginInput!) {
    login(input: $input) {
      token
      tokenType
      expiresIn
      user {
        id
        username
        email
        role
        ${AVATAR_CARD_FIELDS}
      }
    }
  }
`;

export const REGISTER_USER_MUTATION = /* GraphQL */ `
  mutation RegisterUser($input: RegisterUserInput!) {
    registerUser(input: $input) {
      token
      tokenType
      expiresIn
      user {
        id
        username
        email
        role
        ${AVATAR_CARD_FIELDS}
      }
    }
  }
`;
