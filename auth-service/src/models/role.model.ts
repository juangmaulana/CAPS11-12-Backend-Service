export class Role {
  constructor(
    public id: number,
    public name: string,
  ){
    if (id < 0) throw new Error('id must be a positive integer');
    if (name.length < 1) throw new Error('name must have at least 1 character');
  }
};

