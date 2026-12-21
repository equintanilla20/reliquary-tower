export const ME_QUERY = /* GraphQL */ `
  query Me {
    me {
      id
      username
      email
      role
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
      }
    }
  }
`;
