import { Role } from './role.model.js';

export class User {
  constructor(
    public id: number,
    public role: Role,
    public name: string,
    public email: string,
    public passwordHash: string,
    public lastLoginAt: Date | null = null,
    public createdAt: Date = new Date(),
    public updatedAt: Date = new Date(),
  ){
    if (id < 0) throw new Error('id must be a positive integer');
    if (name.length < 1) throw new Error('name must have at least 1 character');
    if (email.length < 1) throw new Error('email must have at least 1 character');
    if (passwordHash.length < 1) throw new Error('passwordHash must have at least 1 character');
  }
};